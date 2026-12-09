export enum ReportCategory {
  TRAFFIC = 'traffic',
  WEATHER = 'weather',
  FIRE = 'fire',
  SECURITY = 'security',
  MEDICAL = 'medical',
  UTILITIES = 'utilities',
  COMMUNITY = 'community',
  EVENT = 'event',
  OTHER = 'other',
}

export enum ReportState {
  UNVERIFIED = 'unverified',
  UNDER_REVIEW = 'under_review',
  CORROBORATED = 'corroborated',
  VERIFIED = 'verified',
  DISPUTED = 'disputed',
  STALE = 'stale',
  RESOLVED = 'resolved',
  REMOVED = 'removed',
}

export const PUBLIC_REPORT_STATES: ReportState[] = [
  ReportState.UNVERIFIED,
  ReportState.CORROBORATED,
  ReportState.VERIFIED,
  ReportState.DISPUTED,
  ReportState.RESOLVED,
];

export const VOTABLE_REPORT_STATES: ReportState[] = [
  ReportState.UNVERIFIED,
  ReportState.CORROBORATED,
  ReportState.DISPUTED,
];

export enum LocationPrecision {
  EXACT = 'exact',
  APPROXIMATE = 'approximate',
  AREA = 'area',
  NEIGHBOURHOOD = 'neighbourhood',
}

export interface ReportResponse {
  id: string;
  reporterId: string;
  category: ReportCategory;
  description: string;
  observedAt: Date;
  submittedAt: Date;
  coordinates: {
    type: 'Point';
    coordinates: [number, number];
  };
  locationPrecision: LocationPrecision;
  stateCode?: string;
  stateName?: string;
  lgaId?: string;
  lgaName?: string;
  wardId?: string;
  wardName?: string;
  state: ReportState;
  evidenceReferences?: string[];
  reporter?: {
    id: string;
    displayName: string;
  };
  confirmationsCount?: number;
  disputesCount?: number;
}

export interface FeedQueryParams {
  postcode?: string;
  stateCode?: string;
  lgaId?: string;
  wardId?: string;
  latitude?: number;
  longitude?: number;
  radius?: number;
  category?: ReportCategory;
  state?: ReportState;
  limit?: number;
  offset?: number;
  since?: string;
  cursor?: string;
}

export interface MyReportsQueryParams {
  category?: ReportCategory;
  state?: ReportState;
  limit?: number;
  cursor?: string;
}

export interface FeedPage<T> {
  items: T[];
  nextCursor: string | null;
}

export interface MapPoint {
  id: string;
  latitude: number;
  longitude: number;
  category: ReportCategory;
  state: ReportState;
  stateCode?: string;
  lgaId?: string;
}

export interface MapPointsQueryParams {
  postcode?: string;
  stateCode?: string;
  lgaId?: string;
  wardId?: string;
  latitude?: number;
  longitude?: number;
  radius?: number;
  category?: ReportCategory;
  state?: ReportState;
  limit?: number;
}
