/**
 * FND-03d — Product default Bud legal-entity catalog (Gnanova + Meridian).
 * id = code. No portfolioTag (not on LegalEntity schema). No cross-portfolio aliases.
 * Demo registration / tax fields are placeholders only.
 */
import type { LegalEntity } from "./types.ts";

export type DefaultLegalEntitySeed = Omit<LegalEntity, "workspaceId" | "createdAt" | "updatedAt">;

export const MERIDIAN_ENTITY_CODES = ["RCP", "MHLP", "MCL", "BRL", "CCL", "SLH"] as const;
export type MeridianEntityCode = (typeof MERIDIAN_ENTITY_CODES)[number];

export const GNANOVA_ENTITY_CODES = ["GNV-RE", "GNV-PROP", "GNV-INFRA"] as const;

/** Gnanova portfolio — preserved from prior seed. */
export const GNANOVA_DEFAULT_ENTITIES: DefaultLegalEntitySeed[] = [
  {
    id: "GNV-RE",
    code: "GNV-RE",
    name: "Gnanova Real Estate Pvt Ltd",
    type: "Private Limited",
    currency: "INR",
    country: "India",
    registrationNumber: "U70100TG2015PTC099001",
    taxId: "36AABCG1234F1Z5",
    fiscalYearStartMonth: 4,
    isHoldingCompany: false,
    status: "Active",
  },
  {
    id: "GNV-PROP",
    code: "GNV-PROP",
    name: "Gnanova Properties LLP",
    type: "LLP",
    currency: "INR",
    country: "India",
    registrationNumber: "AAD-1234",
    taxId: "36AABCG5678G1Z5",
    fiscalYearStartMonth: 4,
    isHoldingCompany: false,
    status: "Active",
  },
  {
    id: "GNV-INFRA",
    code: "GNV-INFRA",
    name: "Gnanova Infrastructure Ltd",
    type: "Public Limited",
    currency: "INR",
    country: "India",
    registrationNumber: "U45200TG2010PLC070001",
    taxId: "36AABCG9012H1Z5",
    fiscalYearStartMonth: 4,
    isHoldingCompany: true,
    consolidationGroup: "Gnanova Group",
    status: "Active",
  },
];

/**
 * Meridian portfolio — codes aligned with CDM `baseEntities` / AR samples.
 * Soft parent RCP noted in notes; Bud has no parent FK.
 */
export const MERIDIAN_DEFAULT_ENTITIES: DefaultLegalEntitySeed[] = [
  {
    id: "RCP",
    code: "RCP",
    name: "Ridgeline Capital Partners",
    type: "Other",
    currency: "USD",
    country: "United States",
    fiscalYearStartMonth: 1,
    isHoldingCompany: true,
    consolidationGroup: "Meridian Ventures Group",
    status: "Active",
    notes: "Demo placeholder · Meridian holding / parent group",
  },
  {
    id: "MHLP",
    code: "MHLP",
    name: "Meridian Holdings LP",
    type: "Partnership",
    currency: "USD",
    country: "United States",
    fiscalYearStartMonth: 1,
    isHoldingCompany: true,
    consolidationGroup: "Meridian Ventures Group",
    status: "Active",
    notes: "Demo placeholder · soft parent RCP · never equated to GNV-RE",
  },
  {
    id: "MCL",
    code: "MCL",
    name: "Meridian Construction LLC",
    type: "Other",
    currency: "USD",
    country: "United States",
    fiscalYearStartMonth: 1,
    isHoldingCompany: false,
    consolidationGroup: "Meridian Ventures Group",
    status: "Active",
    notes: "Demo placeholder · soft parent RCP",
  },
  {
    id: "BRL",
    code: "BRL",
    name: "Bluestone Rentals LLC",
    type: "Other",
    currency: "USD",
    country: "United States",
    fiscalYearStartMonth: 1,
    isHoldingCompany: false,
    consolidationGroup: "Meridian Ventures Group",
    status: "Active",
    notes: "Demo placeholder · soft parent RCP",
  },
  {
    id: "CCL",
    code: "CCL",
    name: "Crestview Commercial LLC",
    type: "Other",
    currency: "USD",
    country: "United States",
    fiscalYearStartMonth: 1,
    isHoldingCompany: false,
    consolidationGroup: "Meridian Ventures Group",
    status: "Active",
    notes: "Demo placeholder · soft parent RCP",
  },
  {
    id: "SLH",
    code: "SLH",
    name: "Summit Land Holdings LLC",
    type: "Other",
    currency: "USD",
    country: "United States",
    fiscalYearStartMonth: 1,
    isHoldingCompany: false,
    consolidationGroup: "Meridian Ventures Group",
    status: "Active",
    notes: "Demo placeholder · soft parent RCP",
  },
];

/** Full product seed catalog: Gnanova then Meridian. */
export const DEFAULT_LEGAL_ENTITIES: DefaultLegalEntitySeed[] = [
  ...GNANOVA_DEFAULT_ENTITIES,
  ...MERIDIAN_DEFAULT_ENTITIES,
];
