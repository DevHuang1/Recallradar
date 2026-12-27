use sqlx::{postgres::PgPoolOptions, FromRow, PgPool, Postgres, Transaction};
use std::time::Duration;

use crate::models::{OutcomeReport, RecordReport};

#[derive(Clone)]
pub struct ReportRepository {
    pool: PgPool,
}

#[derive(Debug, FromRow)]
struct RecordRow {
    id: String,
    record_id: String,
    category: String,
    message: String,
    created_at_unix: i64,
    status: String,
    reviewed_at_unix: Option<i64>,
}

impl TryFrom<RecordRow> for RecordReport {
    type Error = &'static str;

    fn try_from(row: RecordRow) -> Result<Self, Self::Error> {
        Ok(Self {
            id: row.id,
            record_id: row.record_id,
            category: row.category,
            message: row.message,
            created_at_unix: u64::try_from(row.created_at_unix)
                .map_err(|_| "invalid created timestamp")?,
            status: row.status,
            reviewed_at_unix: row
                .reviewed_at_unix
                .map(u64::try_from)
                .transpose()
                .map_err(|_| "invalid reviewed timestamp")?,
        })
    }
}

#[derive(Debug, FromRow)]
struct OutcomeRow {
    id: String,
    idempotency_key: Option<String>,
    context: String,
    outcome: String,
    action: String,
    usefulness: Option<String>,
    language: String,
    mode: String,
    country_code: Option<String>,
    region_code: Option<String>,
    source_record_id: Option<String>,
    created_at_unix: i64,
    received_at_unix: i64,
    status: String,
    reviewed_at_unix: Option<i64>,
}

impl TryFrom<OutcomeRow> for OutcomeReport {
    type Error = &'static str;

    fn try_from(row: OutcomeRow) -> Result<Self, Self::Error> {
        Ok(Self {
            id: row.id,
            idempotency_key: row.idempotency_key,
            context: row.context,
            outcome: row.outcome,
            action: row.action,
            usefulness: row.usefulness,
            language: row.language,
            mode: row.mode,
            country_code: row.country_code,
            region_code: row.region_code,
            source_record_id: row.source_record_id,
            created_at_unix: u64::try_from(row.created_at_unix)
                .map_err(|_| "invalid created timestamp")?,
            received_at_unix: u64::try_from(row.received_at_unix)
                .map_err(|_| "invalid received timestamp")?,
            status: row.status,
            reviewed_at_unix: row
                .reviewed_at_unix
                .map(u64::try_from)
                .transpose()
                .map_err(|_| "invalid reviewed timestamp")?,
        })
    }
}

fn protocol_error(error: &'static str) -> sqlx::Error {
    sqlx::Error::Protocol(error.to_string())
}

impl ReportRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    pub async fn insert_record(&self, report: &RecordReport) -> Result<(), sqlx::Error> {
        let mut tx = self.pool.begin().await?;
        sqlx::query("INSERT INTO record_reports (id, record_id, category, message, created_at_unix, status, reviewed_at_unix) VALUES ($1,$2,$3,$4,$5,$6,$7)")
            .bind(&report.id).bind(&report.record_id).bind(&report.category).bind(&report.message)
            .bind(report.created_at_unix as i64).bind(&report.status).bind(report.reviewed_at_unix.map(|v| v as i64))
            .execute(&mut *tx).await?;
        audit(
            &mut tx,
            "record_report_created",
            "record_report",
            Some(&report.id),
            serde_json::json!({"record_id": report.record_id, "category": report.category}),
        )
        .await?;
        tx.commit().await
    }

    pub async fn insert_outcome(&self, report: &OutcomeReport) -> Result<bool, sqlx::Error> {
        let mut tx = self.pool.begin().await?;
        let result = sqlx::query("INSERT INTO outcome_reports (id, idempotency_key, context, outcome, action, usefulness, language, mode, country_code, region_code, source_record_id, created_at_unix, received_at_unix, status, reviewed_at_unix) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) ON CONFLICT (idempotency_key) DO NOTHING")
            .bind(&report.id).bind(&report.idempotency_key).bind(&report.context).bind(&report.outcome).bind(&report.action)
            .bind(&report.usefulness).bind(&report.language).bind(&report.mode).bind(&report.country_code).bind(&report.region_code)
            .bind(&report.source_record_id).bind(report.created_at_unix as i64).bind(report.received_at_unix as i64)
            .bind(&report.status).bind(report.reviewed_at_unix.map(|v| v as i64)).execute(&mut *tx).await?;
        if result.rows_affected() == 1 {
            audit(&mut tx, "outcome_report_created", "outcome_report", Some(&report.id), serde_json::json!({"context": report.context, "language": report.language, "mode": report.mode})).await?;
        }
        tx.commit().await?;
        Ok(result.rows_affected() == 1)
    }

    pub async fn record_by_id(&self, id: &str) -> Result<Option<RecordReport>, sqlx::Error> {
        let row = sqlx::query_as::<_, RecordRow>("SELECT id, record_id, category, message, created_at_unix, status, reviewed_at_unix FROM record_reports WHERE id = $1")
            .bind(id).fetch_optional(&self.pool).await?;
        row.map(TryInto::try_into)
            .transpose()
            .map_err(|error| protocol_error(error))
    }

    pub async fn outcome_by_idempotency(
        &self,
        key: &str,
    ) -> Result<Option<OutcomeReport>, sqlx::Error> {
        let row = sqlx::query_as::<_, OutcomeRow>("SELECT id, idempotency_key, context, outcome, action, usefulness, language, mode, country_code, region_code, source_record_id, created_at_unix, received_at_unix, status, reviewed_at_unix FROM outcome_reports WHERE idempotency_key = $1")
            .bind(key).fetch_optional(&self.pool).await?;
        row.map(TryInto::try_into)
            .transpose()
            .map_err(|error| protocol_error(error))
    }

    pub async fn add_android_rating(
        &self,
        stars: i64,
        updated_at_unix: i64,
    ) -> Result<(), sqlx::Error> {
        sqlx::query(
            "INSERT INTO android_ratings (stars, rating_count, updated_at_unix) VALUES ($1, 1, $2) \
             ON CONFLICT (stars) DO UPDATE SET rating_count = android_ratings.rating_count + 1, \
             updated_at_unix = EXCLUDED.updated_at_unix",
        )
        .bind(stars)
        .bind(updated_at_unix)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    /// Returns `(rating_count, total_score)` across all star buckets.
    pub async fn android_ratings_summary(&self) -> Result<(u64, u64), sqlx::Error> {
        let row = sqlx::query_as::<_, (i64, i64)>(
            "SELECT COALESCE(SUM(rating_count), 0)::BIGINT, \
             COALESCE(SUM(stars::BIGINT * rating_count), 0)::BIGINT FROM android_ratings",
        )
        .fetch_one(&self.pool)
        .await?;
        Ok((
            u64::try_from(row.0).unwrap_or(0),
            u64::try_from(row.1).unwrap_or(0),
        ))
    }

    pub async fn all_records(&self) -> Result<Vec<RecordReport>, sqlx::Error> {
        let rows = sqlx::query_as::<_, RecordRow>("SELECT id, record_id, category, message, created_at_unix, status, reviewed_at_unix FROM record_reports ORDER BY created_at_unix DESC").fetch_all(&self.pool).await?;
        rows.into_iter()
            .map(TryInto::try_into)
            .collect::<Result<Vec<_>, _>>()
            .map_err(protocol_error)
    }

    pub async fn all_outcomes(&self) -> Result<Vec<OutcomeReport>, sqlx::Error> {
        let rows = sqlx::query_as::<_, OutcomeRow>("SELECT id, idempotency_key, context, outcome, action, usefulness, language, mode, country_code, region_code, source_record_id, created_at_unix, received_at_unix, status, reviewed_at_unix FROM outcome_reports ORDER BY received_at_unix DESC").fetch_all(&self.pool).await?;
        rows.into_iter()
            .map(TryInto::try_into)
            .collect::<Result<Vec<_>, _>>()
            .map_err(protocol_error)
    }

    pub async fn update_record_status(
        &self,
        id: &str,
        status: &str,
        reviewed_at: Option<i64>,
    ) -> Result<bool, sqlx::Error> {
        let mut tx = self.pool.begin().await?;
        let result = sqlx::query(
            "UPDATE record_reports SET status = $2, reviewed_at_unix = $3 WHERE id = $1",
        )
        .bind(id)
        .bind(status)
        .bind(reviewed_at)
        .execute(&mut *tx)
        .await?;
        if result.rows_affected() == 1 {
            audit(
                &mut tx,
                "record_report_status_changed",
                "record_report",
                Some(id),
                serde_json::json!({"new_status": status}),
            )
            .await?;
        }
        tx.commit().await?;
        Ok(result.rows_affected() == 1)
    }

    pub async fn update_outcome_status(
        &self,
        id: &str,
        status: &str,
        reviewed_at: Option<i64>,
    ) -> Result<bool, sqlx::Error> {
        let mut tx = self.pool.begin().await?;
        let result = sqlx::query(
            "UPDATE outcome_reports SET status = $2, reviewed_at_unix = $3 WHERE id = $1",
        )
        .bind(id)
        .bind(status)
        .bind(reviewed_at)
        .execute(&mut *tx)
        .await?;
        if result.rows_affected() == 1 {
            audit(
                &mut tx,
                "outcome_report_status_changed",
                "outcome_report",
                Some(id),
                serde_json::json!({"new_status": status}),
            )
            .await?;
        }
        tx.commit().await?;
        Ok(result.rows_affected() == 1)
    }
}

async fn audit(
    tx: &mut Transaction<'_, Postgres>,
    event_type: &str,
    entity_type: &str,
    entity_id: Option<&str>,
    metadata: serde_json::Value,
) -> Result<(), sqlx::Error> {
    sqlx::query("INSERT INTO audit_events (event_type, entity_type, entity_id, actor_type, metadata) VALUES ($1,$2,$3,'system',$4)")
        .bind(event_type).bind(entity_type).bind(entity_id).bind(metadata).execute(&mut **tx).await?;
    Ok(())
}

pub async fn connect_and_migrate(url: &str) -> Result<ReportRepository, sqlx::Error> {
    let pool = PgPoolOptions::new()
        .max_connections(10)
        .min_connections(1)
        .acquire_timeout(Duration::from_secs(5))
        .connect(url)
        .await?;
    sqlx::migrate!("./migrations").run(&pool).await?;
    Ok(ReportRepository::new(pool))
}
