export interface GeographyState {
  code: string;
  name: string;
  slug: string;
  isoCode: string;
  capital: string;
  zone: string;
  latitude: number;
  longitude: number;
  bbox: [number, number, number, number];
  lgaCount: number;
  wardCount: number;
}

export interface GeographyLga {
  id: string;
  stateCode: string;
  code: string;
  name: string;
  slug: string;
  latitude: number;
  longitude: number;
  bbox: [number, number, number, number];
  wardCount: number;
}

export interface GeographyWard {
  id: string;
  lgaId: string;
  stateCode: string;
  code: string;
  name: string;
}

export interface GeographyDataset {
  source: Record<string, string>;
  states: GeographyState[];
  lgas: GeographyLga[];
  wards: GeographyWard[];
}

export interface ResolvedGeography {
  stateCode?: string;
  stateName?: string;
  lgaId?: string;
  lgaName?: string;
  wardId?: string;
  wardName?: string;
  latitude?: number;
  longitude?: number;
}

export interface GeographySearchResult {
  type: 'state' | 'lga' | 'ward';
  id: string;
  name: string;
  stateCode: string;
  stateName: string;
  lgaId?: string;
  lgaName?: string;
  latitude: number;
  longitude: number;
}
