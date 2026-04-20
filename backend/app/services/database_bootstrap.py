import sqlite3
from pathlib import Path


APP_SCHEMA = """
CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    preview TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    sql_text TEXT,
    query_result_json TEXT,
    chart_spec_json TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (session_id) REFERENCES sessions (id) ON DELETE CASCADE
);
"""


ANALYTICS_SCHEMA = """
DROP TABLE IF EXISTS sales_records;
DROP TABLE IF EXISTS customer_retention;

CREATE TABLE sales_records (
    id INTEGER PRIMARY KEY,
    region TEXT NOT NULL,
    quarter TEXT NOT NULL,
    revenue INTEGER NOT NULL,
    cost INTEGER NOT NULL
);

INSERT INTO sales_records (region, quarter, revenue, cost) VALUES
    ('华东', '2024Q4', 182, 95),
    ('华南', '2024Q4', 156, 88),
    ('华北', '2024Q4', 121, 70),
    ('西南', '2024Q4', 77, 43),
    ('华东', '2025Q1', 205, 102),
    ('华南', '2025Q1', 164, 92),
    ('华北', '2025Q1', 132, 74),
    ('西南', '2025Q1', 89, 47);

CREATE TABLE customer_retention (
    id INTEGER PRIMARY KEY,
    week TEXT NOT NULL,
    retention_rate REAL NOT NULL
);

INSERT INTO customer_retention (week, retention_rate) VALUES
    ('第1周', 88.0),
    ('第2周', 76.0),
    ('第3周', 71.0),
    ('第4周', 67.0);
"""


def bootstrap_app_database(path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(path) as connection:
        connection.executescript(APP_SCHEMA)
        connection.commit()


def bootstrap_analytics_database(path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(path) as connection:
        connection.executescript(ANALYTICS_SCHEMA)
        connection.commit()
