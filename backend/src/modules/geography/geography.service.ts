import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import {
  GeographyDataset,
  GeographyLga,
  GeographySearchResult,
  GeographyState,
  GeographyWard,
  ResolvedGeography,
} from './interfaces/geography.interface.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

const STATE_ALIASES: Record<string, string[]> = {
  '25': ['Nassarawa'],
  '37': ['Federal Capital Territory', 'Abuja'],
};

function normalize(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

function distanceKm(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
): number {
  const radius = 6371;
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const deltaLat = toRadians(b.latitude - a.latitude);
  const deltaLng = toRadians(b.longitude - a.longitude);
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);
  const h =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2;
  return 2 * radius * Math.asin(Math.sqrt(h));
}

@Injectable()
export class GeographyService implements OnModuleInit {
  private dataset: GeographyDataset;
  private readonly stateByCode = new Map<string, GeographyState>();
  private readonly stateBySlug = new Map<string, GeographyState>();
  private readonly stateByName = new Map<string, GeographyState>();
  private readonly lgaById = new Map<string, GeographyLga>();
  private readonly lgasByState = new Map<string, GeographyLga[]>();
  private readonly wardById = new Map<string, GeographyWard>();
  private readonly wardsByLga = new Map<string, GeographyWard[]>();

  onModuleInit() {
    this.dataset = JSON.parse(
      readFileSync(join(__dirname, 'data', 'nigeria-geography.json'), 'utf8'),
    ) as GeographyDataset;

    if (
      this.dataset.states.length !== 37 ||
      this.dataset.lgas.length !== 774 ||
      this.dataset.wards.length !== 8809
    ) {
      throw new Error(
        'National geography dataset is incomplete; expected 37 states, 774 LGAs, and 8,809 wards.',
      );
    }

    for (const state of this.dataset.states) {
      this.stateByCode.set(state.code, state);
      this.stateBySlug.set(state.slug, state);
      this.stateByName.set(normalize(state.name), state);
      for (const alias of STATE_ALIASES[state.code] ?? [])
        this.stateByName.set(normalize(alias), state);
      this.lgasByState.set(state.code, []);
    }

    for (const lga of this.dataset.lgas) {
      this.lgaById.set(lga.id, lga);
      const lgas = this.lgasByState.get(lga.stateCode);
      if (!lgas) throw new Error(`LGA ${lga.id} has unknown state.`);
      lgas.push(lga);
      this.wardsByLga.set(lga.id, []);
    }

    for (const ward of this.dataset.wards) {
      this.wardById.set(ward.id, ward);
      const wards = this.wardsByLga.get(ward.lgaId);
      if (!wards) throw new Error(`Ward ${ward.id} has unknown LGA.`);
      wards.push(ward);
    }
  }

  stats() {
    return {
      states: this.dataset.states.length,
      lgas: this.dataset.lgas.length,
      wards: this.dataset.wards.length,
      source: this.dataset.source,
    };
  }

  listStates(): GeographyState[] {
    return this.dataset.states;
  }

  getState(codeOrSlug: string): GeographyState {
    const state =
      this.stateByCode.get(this.normalizeStateCode(codeOrSlug)) ??
      this.stateBySlug.get(codeOrSlug.trim().toLowerCase());
    if (!state) throw new NotFoundException('State not found');
    return state;
  }

  findStateByName(name: string): GeographyState | undefined {
    return this.stateByName.get(normalize(name));
  }

  listLgas(stateCode: string): GeographyLga[] {
    const state = this.getState(stateCode);
    return this.lgasByState.get(state.code) ?? [];
  }

  getLga(id: string): GeographyLga {
    const lga = this.lgaById.get(this.normalizeLgaId(id));
    if (!lga) throw new NotFoundException('LGA not found');
    return lga;
  }

  findLgaByName(stateCode: string, name: string): GeographyLga | undefined {
    const state = this.getState(stateCode);
    return (this.lgasByState.get(state.code) ?? []).find(
      (lga) => normalize(lga.name) === normalize(name),
    );
  }

  listWards(lgaId: string): GeographyWard[] {
    const lga = this.getLga(lgaId);
    return this.wardsByLga.get(lga.id) ?? [];
  }

  resolveLocation(input: {
    stateCode?: string;
    lgaId?: string;
    wardId?: string;
  }): ResolvedGeography {
    const stateCode = input.stateCode
      ? this.normalizeStateCode(input.stateCode)
      : undefined;
    const lgaId = input.lgaId ? this.normalizeLgaId(input.lgaId) : undefined;
    const wardId = input.wardId ? this.normalizeWardId(input.wardId) : undefined;

    let state = stateCode ? this.stateByCode.get(stateCode) : undefined;
    if (stateCode && !state)
      throw new BadRequestException('Unknown state code.');

    let lga = lgaId ? this.lgaById.get(lgaId) : undefined;
    if (lgaId && !lga) throw new BadRequestException('Unknown LGA.');
    if (lga && state && lga.stateCode !== state.code)
      throw new BadRequestException('LGA does not belong to the selected state.');
    if (lga && !state) state = this.stateByCode.get(lga.stateCode);

    let ward = wardId ? this.wardById.get(wardId) : undefined;
    if (wardId && !ward) throw new BadRequestException('Unknown ward.');
    if (ward && lga && ward.lgaId !== lga.id)
      throw new BadRequestException('Ward does not belong to the selected LGA.');
    if (ward && state && ward.stateCode !== state.code)
      throw new BadRequestException(
        'Ward does not belong to the selected state.',
      );
    if (ward && !lga) lga = this.lgaById.get(ward.lgaId);
    if (ward && !state) state = this.stateByCode.get(ward.stateCode);

    return {
      stateCode: state?.code,
      stateName: state?.name,
      lgaId: lga?.id,
      lgaName: lga?.name,
      wardId: ward?.id,
      wardName: ward?.name,
      latitude: lga?.latitude ?? state?.latitude,
      longitude: lga?.longitude ?? state?.longitude,
    };
  }

  nearestLga(
    latitude: number,
    longitude: number,
    maxDistanceKm = 25,
  ): GeographyLga | null {
    let nearest: GeographyLga | null = null;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (const lga of this.dataset.lgas) {
      const distance = distanceKm(
        { latitude, longitude },
        { latitude: lga.latitude, longitude: lga.longitude },
      );
      if (distance < nearestDistance) {
        nearest = lga;
        nearestDistance = distance;
      }
    }
    return nearest && nearestDistance <= maxDistanceKm ? nearest : null;
  }

  search(query: string, limit = 20): GeographySearchResult[] {
    const needle = normalize(query);
    if (!needle) return [];

    const scored: Array<{
      score: number;
      typeOrder: number;
      result: GeographySearchResult;
    }> = [];
    const scoreFor = (name: string) => {
      const normalized = normalize(name);
      if (normalized === needle) return 0;
      if (normalized.startsWith(needle)) return 1;
      return 2;
    };

    for (const state of this.dataset.states) {
      const aliases = STATE_ALIASES[state.code] ?? [];
      const matchesName = normalize(state.name).includes(needle);
      const matchesAlias = aliases.some((alias) =>
        normalize(alias).includes(needle),
      );
      if (!matchesName && !matchesAlias) continue;
      scored.push({
        score: Math.min(scoreFor(state.name), ...aliases.map(scoreFor)),
        typeOrder: 0,
        result: {
          type: 'state',
          id: state.code,
          name: state.name,
          stateCode: state.code,
          stateName: state.name,
          latitude: state.latitude,
          longitude: state.longitude,
        },
      });
    }

    for (const lga of this.dataset.lgas) {
      if (!normalize(lga.name).includes(needle)) continue;
      const state = this.stateByCode.get(lga.stateCode);
      scored.push({
        score: scoreFor(lga.name),
        typeOrder: 1,
        result: {
          type: 'lga',
          id: lga.id,
          name: lga.name,
          stateCode: lga.stateCode,
          stateName: state?.name ?? '',
          lgaId: lga.id,
          lgaName: lga.name,
          latitude: lga.latitude,
          longitude: lga.longitude,
        },
      });
    }

    for (const ward of this.dataset.wards) {
      if (!normalize(ward.name).includes(needle)) continue;
      const lga = this.lgaById.get(ward.lgaId);
      const state = lga ? this.stateByCode.get(lga.stateCode) : undefined;
      scored.push({
        score: scoreFor(ward.name),
        typeOrder: 2,
        result: {
          type: 'ward',
          id: ward.id,
          name: ward.name,
          stateCode: ward.stateCode,
          stateName: state?.name ?? '',
          lgaId: ward.lgaId,
          lgaName: lga?.name ?? '',
          latitude: lga?.latitude ?? 0,
          longitude: lga?.longitude ?? 0,
        },
      });
    }

    return scored
      .sort(
        (a, b) =>
          a.score - b.score ||
          a.typeOrder - b.typeOrder ||
          a.result.name.localeCompare(b.result.name),
      )
      .slice(0, limit)
      .map((entry) => entry.result);
  }

  private normalizeStateCode(code: string): string {
    const trimmed = code.trim();
    return /^\d{1,2}$/.test(trimmed) ? trimmed.padStart(2, '0') : trimmed;
  }

  private normalizeLgaId(id: string): string {
    const match = id.trim().match(/^(\d{1,2})-?(\d{1,2})$/);
    return match
      ? `${match[1].padStart(2, '0')}-${match[2].padStart(2, '0')}`
      : id.trim();
  }

  private normalizeWardId(id: string): string {
    const match = id.trim().match(/^(\d{1,2})-?(\d{1,2})-?(\d{1,2})$/);
    return match
      ? `${match[1].padStart(2, '0')}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`
      : id.trim();
  }
}
