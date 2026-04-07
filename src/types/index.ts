export interface Company {
  cik: string;
  ticker: string | null;
  name: string | null;
  updatedAt: Date;
}

export interface Filing {
  id: string;
  cik: string;
  formType: string;
  filedAt: Date;
  accession: string;
  primaryDoc: string;
  secUrl: string;
  createdAt: Date;
}

export interface FilingSection {
  id: string;
  filingId: string;
  section: string;
  rawHtml: string | null;
  rawText: string;
  cleanText: string;
  chunksJson: Chunk[] | null;
  createdAt: Date;
}

export interface Chunk {
  title: string;
  text: string;
  startIndex: number;
  endIndex: number;
}

export interface Report {
  id: string;
  cik: string;
  latestFilingId: string;
  priorFilingId: string;
  type: string;
  payload: RiskDiffReport;
  createdAt: Date;
  updatedAt: Date;
}

export interface RiskDiffReport {
  company: {
    cik: string;
    ticker: string | null;
    name: string | null;
  };
  filings: {
    latest: {
      form: string;
      filedAt: string;
      accession: string;
    };
    prior: {
      form: string;
      filedAt: string;
      accession: string;
    };
  };
  summary: {
    newCount: number;
    removedCount: number;
    changedCount: number;
  };
  newItems: RiskItem[];
  removedItems: RiskItem[];
  changedItems: ChangedRiskItem[];
}

export interface RiskItem {
  titleGuess: string;
  excerpt: string;
  sourceRef: {
    chunkIndex: number;
    filingId: string;
  };
}

export interface ChangedRiskItem extends RiskItem {
  beforeExcerpt: string;
  afterExcerpt: string;
  diffSnippet: string;
}

export interface Job {
  id: string;
  type: string;
  status: 'queued' | 'running' | 'done' | 'failed';
  payload: Record<string, unknown>;
  error: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SECSubmission {
  cik: string;
  entityType: string;
  sic: string;
  sicDescription: string;
  insiderTransactionForOwnerExists: number;
  insiderTransactionForIssuerExists: number;
  name: string;
  tickers: string[];
  exchanges: string[];
  ein: string;
  description: string;
  website: string;
  investorWebsite: string;
  category: string;
  fiscalYearEnd: string;
  stateOfIncorporation: string;
  stateOfIncorporationDescription: string;
  addresses: {
    mailing: SECAddress;
    business: SECAddress;
  };
  phone: string;
  flags: string;
  formerNames: Array<{
    name: string;
    from: string;
    to: string;
  }>;
  filings: {
    recent: SECFiling[];
    files: Array<{
      name: string;
      filingCount: number;
      filingFrom: string;
      filingTo: string;
    }>;
  };
}

export interface SECAddress {
  street1: string;
  street2: string | null;
  city: string;
  stateOrCountry: string;
  zipCode: string;
  stateOrCountryDescription: string;
}

export interface SECFiling {
  accessionNumber: string[];
  filingDate: string;
  reportDate: string;
  acceptanceDateTime: string;
  act: string;
  form: string;
  fileNumber: string;
  filmNumber: string;
  items: string;
  size: number;
  isXBRL: number;
  isInlineXBRL: number;
  primaryDocument: string;
  primaryDocDescription: string;
}
