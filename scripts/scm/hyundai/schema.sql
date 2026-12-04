PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS companies (
    ticker TEXT PRIMARY KEY, name TEXT NOT NULL, market TEXT, corp_code TEXT UNIQUE,
    krx_url TEXT, corp_code_url TEXT
);
CREATE TABLE IF NOT EXISTS targets (
    ticker TEXT REFERENCES companies(ticker), seed_set TEXT, priority INTEGER NOT NULL,
    source_url TEXT, PRIMARY KEY (ticker, seed_set)
);
CREATE TABLE IF NOT EXISTS documents (
    receipt TEXT PRIMARY KEY, ticker TEXT REFERENCES companies(ticker), fiscal_year INTEGER,
    source_url TEXT NOT NULL, content_sha256 TEXT, retrieved_on TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS finances (
    ticker TEXT REFERENCES companies(ticker), fiscal_year INTEGER, basis TEXT,
    revenue_krw INTEGER, operating_income_krw INTEGER, net_income_krw INTEGER,
    revenue_scope TEXT NOT NULL, source_url TEXT NOT NULL, receipt TEXT,
    verification TEXT NOT NULL, PRIMARY KEY(ticker, fiscal_year, basis, revenue_scope)
);
CREATE TABLE IF NOT EXISTS findings (
    ticker TEXT REFERENCES companies(ticker), receipt TEXT REFERENCES documents(receipt),
    fiscal_year INTEGER, section TEXT, customer_scope TEXT, excerpt TEXT,
    status TEXT NOT NULL DEFAULT 'needs_review',
    PRIMARY KEY(ticker, receipt, section, customer_scope, excerpt)
);
CREATE TABLE IF NOT EXISTS transactions (
    seller TEXT REFERENCES companies(ticker), buyer TEXT REFERENCES companies(ticker),
    fiscal_year INTEGER, customer_scope TEXT, basis TEXT, product TEXT NOT NULL,
    evidence TEXT NOT NULL, amount_krw INTEGER CHECK(amount_krw >= 0),
    denominator_krw INTEGER CHECK(denominator_krw > 0), disclosed_pct REAL CHECK(disclosed_pct BETWEEN 0 AND 100),
    source_url TEXT NOT NULL, section TEXT, status TEXT NOT NULL,
    PRIMARY KEY(seller, buyer, fiscal_year, customer_scope, basis, product, status),
    CHECK(seller <> buyer),
    CHECK(denominator_krw IS NULL OR amount_krw IS NULL OR denominator_krw >= amount_krw)
);
CREATE TABLE IF NOT EXISTS progress (
    ticker TEXT REFERENCES companies(ticker), task TEXT, fiscal_year INTEGER,
    status TEXT NOT NULL, note TEXT, checked_on TEXT NOT NULL,
    PRIMARY KEY(ticker, task, fiscal_year)
);
CREATE TABLE IF NOT EXISTS runs (
    run_id TEXT PRIMARY KEY, started_on TEXT NOT NULL, completed_on TEXT, status TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS issues (
    run_id TEXT REFERENCES runs(run_id), task TEXT, ticker TEXT,
    detail TEXT NOT NULL, logged_on TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS universe (
    list_name TEXT, external_id TEXT, display_no INTEGER, raw_name TEXT, location TEXT, product TEXT,
    size TEXT, page INTEGER, detail_url TEXT, source_url TEXT, collected_on TEXT,
    ticker TEXT REFERENCES companies(ticker), match_status TEXT, PRIMARY KEY(list_name,external_id)
);
CREATE TABLE IF NOT EXISTS seeds (
    name TEXT PRIMARY KEY, priority INTEGER, ticker TEXT REFERENCES companies(ticker),
    status TEXT NOT NULL, source TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS legacy_observations (
    name TEXT PRIMARY KEY REFERENCES seeds(name), fiscal_year INTEGER, reported_hyundai_ratio REAL,
    reported_revenue_krw INTEGER, reported_hyundai_sales_krw INTEGER, reported_kia_ratio REAL,
    prior_basis TEXT, source TEXT, status TEXT NOT NULL DEFAULT 'legacy_unverified'
);
CREATE TABLE IF NOT EXISTS legacy_routes (
    seller TEXT, buyer TEXT, reported_ratio REAL, note TEXT, source TEXT,
    status TEXT NOT NULL DEFAULT 'legacy_unverified', PRIMARY KEY(seller,buyer)
);
CREATE TABLE IF NOT EXISTS listing_evidence (
    ticker TEXT PRIMARY KEY REFERENCES companies(ticker), listed_since TEXT, current_status TEXT,
    historical_status TEXT, source_url TEXT, checked_on TEXT
);
CREATE TABLE IF NOT EXISTS reviewed (
    ticker TEXT REFERENCES companies(ticker), fiscal_year INTEGER, receipt TEXT, source_url TEXT,
    relation_status TEXT, ratio_status TEXT, comparison_note TEXT,
    PRIMARY KEY(ticker,fiscal_year,source_url)
);
CREATE TABLE IF NOT EXISTS grouped_customer_sales (
    ticker TEXT REFERENCES companies(ticker), fiscal_year INTEGER, customer_scope TEXT, buyer_raw TEXT,
    basis TEXT, amount_krw INTEGER, denominator_krw INTEGER, disclosed_pct REAL,
    source_url TEXT, section TEXT, note TEXT, status TEXT,
    PRIMARY KEY (ticker,fiscal_year,customer_scope,basis,source_url)
);
CREATE TABLE IF NOT EXISTS attribution_paths (
    seller TEXT REFERENCES companies(ticker), intermediate TEXT REFERENCES companies(ticker),
    oem TEXT REFERENCES companies(ticker), fiscal_year INTEGER, basis TEXT, ratio1 REAL, ratio2 REAL,
    upstream_source TEXT NOT NULL, oem_source TEXT NOT NULL, attributed_ratio REAL,
    status TEXT NOT NULL, PRIMARY KEY(seller,intermediate,oem,fiscal_year,basis)
);
