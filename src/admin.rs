use axum::{
    extract::{Path as AxumPath, State},
    http::header,
    http::HeaderMap,
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde_json::{json, Value};
use std::path::Path;

use crate::*;

pub(crate) fn admin_token() -> String {
    env_or("ADMIN_TOKEN", "dev-admin")
}

pub(crate) fn admin_token_is_usable(configured_token: &str, mode: &str) -> bool {
    !configured_token.trim().is_empty()
        && !(mode.eq_ignore_ascii_case("live") && configured_token.trim() == "dev-admin")
}

/// Constant-time string equality for secret comparison: running time does
/// not depend on where (or whether) the inputs differ.
pub(crate) fn constant_time_eq(a: &str, b: &str) -> bool {
    let (a, b) = (a.as_bytes(), b.as_bytes());
    let mut diff = (a.len() ^ b.len()) as u32;
    for index in 0..a.len().max(b.len()) {
        let x = a.get(index).copied().unwrap_or(0);
        let y = b.get(index).copied().unwrap_or(0);
        diff |= (x ^ y) as u32;
    }
    diff == 0
}

pub(crate) fn admin_authorized(headers: &HeaderMap) -> bool {
    headers
        .get("x-admin-token")
        .and_then(|value| value.to_str().ok())
        .filter(|_| admin_token_is_usable(&admin_token(), &data_mode()))
        .map(|value| constant_time_eq(value.trim(), &admin_token()))
        .unwrap_or(false)
}

pub(crate) fn unauthorized() -> (StatusCode, Json<Value>) {
    (
        StatusCode::UNAUTHORIZED,
        Json(json!({ "error": "Invalid or missing X-Admin-Token header." })),
    )
}

pub(crate) async fn admin_list_community_flags(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let _guard = state.report_lock.lock().await;
    let store = load_community_store();
    let records = state.registry.read().await.all();
    let rows = community_flags_json(&store, &records, true);
    Ok(Json(json!({ "flags": rows, "total": rows.len() })))
}

/// Authority-ready export of citizen community flags. The ops team can
/// forward this CSV to the relevant regulator through official channels;
/// nothing is sent anywhere automatically.
pub(crate) async fn admin_export_community_flags(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Response, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let _guard = state.report_lock.lock().await;
    let store = load_community_store();
    let records = state.registry.read().await.all();
    fn csv_escape(value: &str) -> String {
        if value.contains(',') || value.contains('"') || value.contains('\n') {
            format!("\"{}\"", value.replace('"', "\"\""))
        } else {
            value.to_string()
        }
    }
    let mut out = String::from(
        "flag_id,product_name,registration_no,batch_no,flag_type,status,\
         votes_counterfeit,votes_genuine,votes_saw_same,first_seen_unix,\
         last_vote_unix,official_match\n",
    );
    for flag in store
        .flags
        .iter()
        .filter(|flag| flag.status != "hidden")
        .filter(|flag| data_mode() == "demo" || !flag.id.starts_with("cf_demo_"))
    {
        let count = |kind: &str| {
            store
                .votes
                .iter()
                .filter(|vote| vote.flag_id == flag.id && vote.vote == kind)
                .count()
        };
        let (counterfeit, genuine, saw_same) = (
            count("counterfeit").to_string(),
            count("genuine").to_string(),
            count("saw_same").to_string(),
        );
        let last_vote = store
            .votes
            .iter()
            .filter(|vote| vote.flag_id == flag.id)
            .map(|vote| vote.created_at_unix)
            .max()
            .unwrap_or(0)
            .to_string();
        let official = official_record_for(&records, flag)
            .map(|record| format!("{} ({})", record.agency, record.country_code))
            .unwrap_or_default();
        let row = [
            flag.id.as_str(),
            flag.product_name.as_str(),
            flag.registration_no.as_str(),
            flag.batch_no.as_str(),
            flag.flag_type.as_str(),
            flag.status.as_str(),
            counterfeit.as_str(),
            genuine.as_str(),
            saw_same.as_str(),
            &flag.created_at_unix.to_string(),
            last_vote.as_str(),
            official.as_str(),
        ];
        out.push_str(
            &row.iter()
                .map(|value| csv_escape(value))
                .collect::<Vec<_>>()
                .join(","),
        );
        out.push('\n');
    }
    Ok((
        [
            (header::CONTENT_TYPE, "text/csv; charset=utf-8"),
            (
                header::CONTENT_DISPOSITION,
                "attachment; filename=\"community-flags-export.csv\"",
            ),
        ],
        out,
    )
        .into_response())
}

pub(crate) async fn admin_update_community_flag(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
    headers: HeaderMap,
    Json(req): Json<CommunityFlagStatusRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let status = req.status.trim().to_lowercase();
    if !["active", "reviewed", "hidden"].contains(&status.as_str()) {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Choose a valid flag status." })),
        ));
    }
    let _guard = state.report_lock.lock().await;
    let mut store = load_community_store();
    let Some(flag) = store.flags.iter_mut().find(|flag| flag.id == id) else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "That community flag was not found." })),
        ));
    };
    flag.status = status.clone();
    save_community_store(&store).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    append_best_effort_audit(
        &state,
        admin_audit_event(
            "community_flag_status",
            &json!({ "flag_id": id, "status": status }),
            vec![id.clone()],
            None,
        ),
    )
    .await;
    Ok(Json(json!({ "ok": true, "flag_id": id, "status": status })))
}

pub(crate) fn valid_outcome_code(value: &str, max_chars: usize) -> bool {
    !value.is_empty()
        && value.chars().count() <= max_chars
        && value
            .chars()
            .all(|character| character.is_ascii_alphanumeric() || matches!(character, '_' | '-'))
}

pub(crate) fn optional_outcome_code(value: Option<String>, max_chars: usize) -> Option<String> {
    value
        .map(|value| value.trim().to_string())
        .filter(|value| valid_outcome_code(value, max_chars))
}

pub(crate) fn outcome_summary_json(reports: &[OutcomeReport]) -> Value {
    fn count_by<F>(reports: &[OutcomeReport], field: F) -> Value
    where
        F: Fn(&OutcomeReport) -> String,
    {
        let mut counts = std::collections::BTreeMap::<String, usize>::new();
        for report in reports {
            *counts.entry(field(report)).or_default() += 1;
        }
        Value::Object(
            counts
                .into_iter()
                .map(|(key, count)| {
                    (
                        key,
                        if count < 5 {
                            json!("suppressed")
                        } else {
                            json!(count)
                        },
                    )
                })
                .collect(),
        )
    }
    json!({
        "total": reports.len(),
        "by_context": count_by(reports, |report| report.context.clone()),
        "by_outcome": count_by(reports, |report| report.outcome.clone()),
        "by_action": count_by(reports, |report| report.action.clone()),
        "by_usefulness": count_by(reports, |report| report.usefulness.clone().unwrap_or_else(|| "not_rated".to_string())),
        "by_language": count_by(reports, |report| report.language.clone()),
        "by_mode": count_by(reports, |report| report.mode.clone()),
        "by_country": count_by(reports, |report| report.country_code.clone().unwrap_or_else(|| "not_provided".to_string())),
        "by_status": count_by(reports, |report| report.status.clone()),
        "small_cell_threshold": 5,
    })
}

pub(crate) async fn admin_outcome_reports(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let _guard = state.report_lock.lock().await;
    let reports = if let Some(database) = &state.report_db {
        database.all_outcomes().await.map_err(|error| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({"error": error.to_string()})),
            )
        })?
    } else {
        load_outcome_reports()
    };
    Ok(Json(json!({
        "reports": reports,
        "summary": outcome_summary_json(&reports),
    })))
}

pub(crate) async fn admin_outcome_summary(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let _guard = state.report_lock.lock().await;
    let reports = if let Some(database) = &state.report_db {
        database.all_outcomes().await.map_err(|error| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({"error": error.to_string()})),
            )
        })?
    } else {
        load_outcome_reports()
    };
    Ok(Json(outcome_summary_json(&reports)))
}

pub(crate) async fn admin_update_outcome_status(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
    headers: HeaderMap,
    Json(req): Json<OutcomeReportStatusRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let status = req.status.trim().to_lowercase();
    if ![
        "new",
        "reviewed",
        "accepted",
        "duplicate",
        "needs_followup",
        "rejected",
    ]
    .contains(&status.as_str())
    {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Invalid outcome report status." })),
        ));
    }
    let _guard = state.report_lock.lock().await;
    if let Some(database) = &state.report_db {
        let updated = database
            .update_outcome_status(&id, &status, (status != "new").then_some(now_unix() as i64))
            .await
            .map_err(|error| {
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(json!({"error": error.to_string()})),
                )
            })?;
        if !updated {
            return Err((
                StatusCode::NOT_FOUND,
                Json(json!({ "error": "Outcome report not found." })),
            ));
        }
        return Ok(Json(json!({ "ok": true })));
    }
    let mut reports = load_outcome_reports();
    let Some(report) = reports.iter_mut().find(|report| report.id == id) else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Outcome report not found." })),
        ));
    };
    report.status = status.clone();
    report.reviewed_at_unix = if status == "new" {
        None
    } else {
        Some(now_unix())
    };
    save_outcome_reports(&reports).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    Ok(Json(json!({ "ok": true })))
}

pub(crate) async fn admin_state_handler(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let admin = state.admin_state.read().await.clone();
    let registry = state.registry.read().await;
    let raw_records = registry.records();
    let records: Vec<Value> = raw_records
        .iter()
        .map(|record| {
            json!({
                "record": record,
                "delisted": admin.delisted_ids.iter().any(|id| id == &record.id),
            })
        })
        .collect();
    let meta = data_meta_json(&registry);
    let quality = data_quality_json(&registry);
    drop(registry);
    let reports = {
        let _guard = state.report_lock.lock().await;
        if let Some(database) = &state.report_db {
            database.all_records().await.map_err(|error| {
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(json!({ "error": error.to_string() })),
                )
            })?
        } else {
            load_record_reports()
        }
    };
    let signoffs = load_regulator_signoffs().map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    let corrections = load_corrections().map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;

    Ok(Json(json!({
        "meta": meta,
        "quality": quality,
        "records": records,
        "reports": reports,
        "delisted_ids": admin.delisted_ids,
        "state_updated_unix": admin.last_updated_unix,
        "sync": sync_status_json(),
        "signoffs": signoffs,
        "corrections": corrections,
    })))
}

pub(crate) async fn admin_signoff(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
    headers: HeaderMap,
    Json(req): Json<RegulatorSignoffRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let reviewer = req.reviewer.trim();
    let decision = req.decision.trim().to_lowercase();
    let note = req.note.trim();
    if reviewer.is_empty() || reviewer.chars().count() > 160 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({"error": "Reviewer name is required."})),
        ));
    }
    if ![
        "approved",
        "verified",
        "needs_changes",
        "needs_correction",
        "rejected",
    ]
    .contains(&decision.as_str())
    {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(
                json!({"error": "Decision must be approved, rejected, needs_changes, verified, or needs_correction."}),
            ),
        ));
    }
    if note.chars().count() < 4 || note.chars().count() > 1200 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({"error": "Add a note between 4 and 1,200 characters."})),
        ));
    }
    let registry = state.registry.read().await;
    let Some(record) = registry
        .records()
        .iter()
        .find(|record| record.id == id)
        .cloned()
    else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({"error": "Recall record not found."})),
        ));
    };
    let signoff = RegulatorSignoff {
        id: new_unique_id("signoff"),
        record_id: record.id,
        agency: record.agency,
        reviewer: reviewer.to_string(),
        decision: decision.clone(),
        note: note.to_string(),
        manifest_id: registry.manifest_id(),
        created_at_unix: now_unix(),
    };
    drop(registry);
    let audit = AuditEvent {
        event_id: new_event_id(),
        event_type: "regulator_signoff_recorded".to_string(),
        actor_type: "regulator".to_string(),
        input_hash: hash_json(&req).unwrap_or_default(),
        output_hash: hash_json(&signoff).unwrap_or_default(),
        dataset_manifest: signoff.manifest_id.clone(),
        record_ids: vec![signoff.record_id.clone()],
        rule_version: "review-policy@1.0.0".to_string(),
        model_version: None,
        human_review: "completed".to_string(),
        created_at_unix: now_unix(),
        verdict: None,
        passport_code: None,
    };
    let _guard = state.audit_lock.lock().await;
    let tx_id = new_unique_id("tx");
    journal::append_entry(
        AUDIT_JOURNAL_FILE,
        "regulator_signoff",
        "intent",
        &tx_id,
        json!({"signoff": signoff, "audit_event": audit}),
    )
    .map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"error": error})),
        )
    })?;
    let mut signoffs = load_regulator_signoffs().map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"error": error})),
        )
    })?;
    if !signoffs.iter().any(|existing| existing.id == signoff.id) {
        signoffs.push(signoff.clone());
        save_regulator_signoffs(&signoffs).map_err(|error| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({"error": error})),
            )
        })?;
    }
    ensure_audit_event(&audit).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"error": error})),
        )
    })?;
    journal::append_entry(
        AUDIT_JOURNAL_FILE,
        "regulator_signoff",
        "commit",
        &tx_id,
        json!({"signoff_id": signoff.id, "audit_event_id": audit.event_id}),
    )
    .map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"error": error})),
        )
    })?;
    Ok(Json(json!({"ok": true, "signoff": signoff})))
}

pub(crate) async fn admin_update_report(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
    headers: HeaderMap,
    Json(req): Json<ReportStatusRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let status = req.status.trim().to_lowercase();
    if !["new", "reviewing", "resolved", "dismissed"].contains(&status.as_str()) {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Status must be new, reviewing, resolved, or dismissed." })),
        ));
    }
    let _guard = state.report_lock.lock().await;
    if let Some(database) = &state.report_db {
        let updated = database
            .update_record_status(&id, &status, (status != "new").then_some(now_unix() as i64))
            .await
            .map_err(|error| {
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(json!({"error": error.to_string()})),
                )
            })?;
        if !updated {
            return Err((
                StatusCode::NOT_FOUND,
                Json(json!({ "error": "Record report not found." })),
            ));
        }
        return Ok(Json(json!({ "ok": true })));
    }
    let mut reports = load_record_reports();
    let Some(report) = reports.iter_mut().find(|report| report.id == id) else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Record report not found." })),
        ));
    };
    report.status = status.clone();
    report.reviewed_at_unix = if status == "new" {
        None
    } else {
        Some(now_unix())
    };
    let report_record_id = report.record_id.clone();
    save_record_reports(&reports).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    drop(_guard);
    let manifest_id = state.registry.read().await.manifest_id();
    let event = admin_audit_event(
        "citizen_report_status_changed",
        &json!({"report_id": id, "status": status}),
        vec![report_record_id],
        manifest_id,
    );
    append_best_effort_audit(&state, event).await;
    Ok(Json(json!({ "ok": true })))
}

pub(crate) async fn admin_ai_notice_draft(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<ai_intake::IntakeRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    match ai_intake::draft_from_notice(&state.http_client, &req).await {
        Ok(response) => {
            let manifest_id = state.registry.read().await.manifest_id();
            let event = admin_audit_event(
                "ai_notice_draft_generated",
                &json!({
                    "source_url": req.source_url.trim(),
                    "notice_chars": req.notice_text.chars().count(),
                    "model": response["model"],
                    "is_complete": response["is_complete"],
                }),
                Vec::new(),
                manifest_id,
            );
            append_best_effort_audit(&state, event).await;
            Ok(Json(response))
        }
        Err(ai_intake::IntakeError::BadRequest(message)) => {
            Err((StatusCode::BAD_REQUEST, Json(json!({ "error": message }))))
        }
        Err(ai_intake::IntakeError::Provider(message)) => Err((
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "error": message })),
        )),
    }
}

pub(crate) async fn admin_create_correction(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
    headers: HeaderMap,
    Json(req): Json<CorrectionProposalRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    validate_proposal(&req)
        .map_err(|error| (StatusCode::BAD_REQUEST, Json(json!({ "error": error }))))?;
    let (manifest_id, record_exists) = {
        let registry = state.registry.read().await;
        (registry.manifest_id(), registry.has_record(&id))
    };
    if !record_exists {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Recall record not found." })),
        ));
    }
    let submitted_by = req.submitted_by.trim().to_string();
    let reason = req.reason.trim().to_string();
    let now = now_unix();
    let proposal = CorrectionProposal {
        id: new_unique_id("corr"),
        record_id: id.clone(),
        proposed_changes: req
            .proposed_changes
            .iter()
            .map(|change| corrections::ProposedFieldChange {
                field: change.field.trim().to_string(),
                proposed_value: change.proposed_value.trim().to_string(),
            })
            .collect(),
        reason: reason.clone(),
        supporting_url: req.supporting_url.trim().to_string(),
        submitted_by: submitted_by.clone(),
        status: "proposed".to_string(),
        manifest_id: manifest_id.clone(),
        created_at_unix: now,
        resolved_at_unix: None,
        resolution_note: None,
        resulting_manifest_id: None,
        publication_state: "not_published".to_string(),
        history: vec![CorrectionHistoryEntry {
            status: "proposed".to_string(),
            note: reason,
            reviewer: submitted_by,
            created_at_unix: now,
            publication_state: "not_published".to_string(),
            resulting_manifest_id: None,
        }],
    };
    let _guard = state.correction_lock.lock().await;
    let mut proposals = load_corrections().map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    proposals.push(proposal.clone());
    save_corrections(&proposals).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    drop(_guard);
    let event = admin_audit_event(
        "correction_proposed",
        &json!({"record_id": id, "correction_id": proposal.id}),
        vec![id],
        proposal.manifest_id.clone(),
    );
    append_best_effort_audit(&state, event).await;
    Ok(Json(json!({ "ok": true, "correction": proposal })))
}

pub(crate) async fn admin_list_corrections(
    headers: HeaderMap,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let corrections = load_corrections().map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    Ok(Json(json!({ "corrections": corrections })))
}

pub(crate) async fn admin_resolve_correction(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
    headers: HeaderMap,
    Json(req): Json<CorrectionResolutionRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    validate_resolution(&req)
        .map_err(|error| (StatusCode::BAD_REQUEST, Json(json!({ "error": error }))))?;
    let status = req.status.trim().to_string();
    let note = req.note.trim().to_string();
    let reviewer = req.reviewer.trim().to_string();
    let _guard = state.correction_lock.lock().await;
    let mut proposals = load_corrections().map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    let Some(proposal) = proposals.iter_mut().find(|proposal| proposal.id == id) else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Correction proposal not found." })),
        ));
    };
    if !can_transition(&proposal.status, &status) {
        return Err((
            StatusCode::CONFLICT,
            Json(json!({"error": format!(
                "Cannot move correction from '{}' to '{}'. Publication is not implemented.",
                proposal.status, status
            )})),
        ));
    }
    let now = now_unix();
    proposal.status = status.clone();
    proposal.resolved_at_unix = Some(now);
    proposal.resolution_note = Some(note.clone());
    proposal.resulting_manifest_id = None;
    proposal.publication_state = "not_published".to_string();
    proposal.history.push(CorrectionHistoryEntry {
        status: status.clone(),
        note,
        reviewer,
        created_at_unix: now,
        publication_state: "not_published".to_string(),
        resulting_manifest_id: None,
    });
    let updated = proposal.clone();
    save_corrections(&proposals).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    drop(_guard);
    let event = admin_audit_event(
        "correction_resolved",
        &json!({"record_id": updated.record_id, "correction_id": updated.id, "status": status}),
        vec![updated.record_id.clone()],
        updated.manifest_id.clone(),
    );
    append_best_effort_audit(&state, event).await;
    Ok(Json(json!({ "ok": true, "correction": updated })))
}

pub(crate) async fn admin_publish_correction(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
    headers: HeaderMap,
    Json(req): Json<PublishCorrectionRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let reviewer = req.reviewer.trim();
    let note = req.note.trim();
    if reviewer.chars().count() < 2 || reviewer.chars().count() > 160 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({"error": "Reviewer must be between 2 and 160 characters."})),
        ));
    }
    if note.chars().count() < 4 || note.chars().count() > 1200 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({"error": "Publication note must be between 4 and 1,200 characters."})),
        ));
    }
    if !req.official_source_checked {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(
                json!({"error": "Confirm that the official source was checked before publishing."}),
            ),
        ));
    }

    let _correction_guard = state.correction_lock.lock().await;
    let _publication_guard = state.publication_lock.lock().await;
    let mut proposals = load_corrections().map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    let Some(index) = proposals.iter().position(|proposal| proposal.id == id) else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({"error": "Correction proposal not found."})),
        ));
    };
    let proposal = proposals[index].clone();
    if proposal.status != "approved" {
        return Err((
            StatusCode::CONFLICT,
            Json(json!({"error": "Only an approved correction can be published."})),
        ));
    }
    if proposal.publication_state != "not_published" {
        return Err((
            StatusCode::CONFLICT,
            Json(json!({"error": "Correction has already been published."})),
        ));
    }
    let (records, active_manifest_id) = {
        let registry = state.registry.read().await;
        (registry.all(), registry.manifest_id())
    };
    let Some(active_manifest_id) = active_manifest_id else {
        return Err((
            StatusCode::CONFLICT,
            Json(json!({"error": "Correction publication requires an active manifest."})),
        ));
    };
    if proposal.manifest_id.as_deref() != Some(active_manifest_id.as_str()) {
        return Err((
            StatusCode::CONFLICT,
            Json(
                json!({"error": "The active manifest changed since this proposal was reviewed; re-review before publishing."}),
            ),
        ));
    }

    let now = now_unix();
    let publication = build_publication(
        Path::new("data"),
        &active_manifest_id,
        &records,
        &proposal,
        reviewer,
        now,
    )
    .map_err(|error| (StatusCode::CONFLICT, Json(json!({ "error": error }))))?;
    let old_active = std::fs::read(&publication.active_path).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(
                json!({"error": format!("Could not read the current active manifest: {}", error)}),
            ),
        )
    })?;
    let old_proposal = proposal.clone();
    let audit_event = admin_audit_event(
        "correction_published",
        &json!({
            "record_id": proposal.record_id,
            "correction_id": proposal.id,
            "previous_manifest_id": active_manifest_id,
            "new_manifest_id": publication.manifest_id,
        }),
        vec![proposal.record_id.clone()],
        Some(publication.manifest_id.clone()),
    );
    let tx_id = new_unique_id("tx");
    journal::append_entry(
        AUDIT_JOURNAL_FILE,
        "publish_correction",
        "intent",
        &tx_id,
        json!({
            "proposal_id": proposal.id,
            "record_id": proposal.record_id,
            "old_active_b64": STANDARD.encode(&old_active),
            "old_proposal": old_proposal,
            "new_manifest_id": publication.manifest_id,
            "snapshot_id": publication.snapshot_id,
            "audit_event": audit_event,
        }),
    )
    .map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"error": error})),
        )
    })?;
    activate_publication(&publication).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"error": error})),
        )
    })?;

    let updated_proposal = {
        let proposal = &mut proposals[index];
        proposal.status = "published".to_string();
        proposal.publication_state = "published".to_string();
        proposal.resulting_manifest_id = Some(publication.manifest_id.clone());
        proposal.resolved_at_unix = Some(now);
        proposal.resolution_note = Some(note.to_string());
        proposal.history.push(CorrectionHistoryEntry {
            status: "published".to_string(),
            note: note.to_string(),
            reviewer: reviewer.to_string(),
            created_at_unix: now,
            publication_state: "published".to_string(),
            resulting_manifest_id: Some(publication.manifest_id.clone()),
        });
        proposal.clone()
    };
    if let Err(error) = save_corrections(&proposals) {
        let _ = restore_active_manifest(&publication.active_path, &old_active);
        let _ = journal::append_entry(
            AUDIT_JOURNAL_FILE,
            "publish_correction",
            "recovery",
            &tx_id,
            json!({"action": "rolled_back", "reason": "save_corrections_failed"}),
        );
        return Err((
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(
                json!({"error": format!("Publication was rolled back because the proposal could not be saved: {}", error)}),
            ),
        ));
    }
    drop(_publication_guard);
    drop(_correction_guard);

    if let Err(error) = reload_registry(&state).await {
        let _ = restore_active_manifest(&publication.active_path, &old_active);
        if let Ok(mut disk) = load_corrections() {
            if let Some(position) = disk.iter().position(|item| item.id == old_proposal.id) {
                disk[position] = old_proposal.clone();
                let _ = save_corrections(&disk);
            }
        }
        let _ = journal::append_entry(
            AUDIT_JOURNAL_FILE,
            "publish_correction",
            "recovery",
            &tx_id,
            json!({"action": "rolled_back", "reason": "reload_failed"}),
        );
        return Err((
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"error": format!("Published manifest could not be reloaded: {}", error)})),
        ));
    }
    let audit_result = {
        let _audit_guard = state.audit_lock.lock().await;
        ensure_audit_event(&audit_event)
    };
    if let Err(error) = audit_result {
        let _ = restore_active_manifest(&publication.active_path, &old_active);
        if let Ok(mut disk) = load_corrections() {
            if let Some(position) = disk.iter().position(|item| item.id == old_proposal.id) {
                disk[position] = old_proposal.clone();
                let _ = save_corrections(&disk);
            }
        }
        let _ = reload_registry(&state).await;
        let _ = journal::append_entry(
            AUDIT_JOURNAL_FILE,
            "publish_correction",
            "recovery",
            &tx_id,
            json!({"action": "rolled_back", "reason": "audit_failed"}),
        );
        return Err((
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(
                json!({"error": format!("Publication was rolled back because its audit event could not be written: {}", error)}),
            ),
        ));
    }
    journal::append_entry(
        AUDIT_JOURNAL_FILE,
        "publish_correction",
        "commit",
        &tx_id,
        json!({
            "proposal_id": updated_proposal.id,
            "new_manifest_id": publication.manifest_id,
            "audit_event_id": audit_event.event_id,
        }),
    )
    .map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"error": error})),
        )
    })?;

    Ok(Json(json!({
        "ok": true,
        "correction": updated_proposal,
        "publication": {
            "manifest_id": publication.manifest_id,
            "snapshot_id": publication.snapshot_id,
            "record_id": publication.record.id,
        }
    })))
}

pub(crate) async fn record_history(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let (manifest_id, record_exists) = {
        let registry = state.registry.read().await;
        (registry.manifest_id(), registry.has_record(&id))
    };
    if !record_exists {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Recall record not found." })),
        ));
    }
    let proposals = load_corrections().map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    let corrections: Vec<Value> = proposals
        .iter()
        .filter(|proposal| proposal.record_id == id)
        .map(|proposal| {
            json!({
                "id": proposal.id,
                "status": proposal.status,
                "proposed_changes": proposal.proposed_changes,
                "reason": proposal.reason,
                "supporting_url": proposal.supporting_url,
                "manifest_id": proposal.manifest_id,
                "created_at_unix": proposal.created_at_unix,
                "resolved_at_unix": proposal.resolved_at_unix,
                "publication_state": proposal.publication_state,
                "resulting_manifest_id": proposal.resulting_manifest_id,
                "history": proposal.history.iter().map(|entry| json!({
                    "status": entry.status,
                    "created_at_unix": entry.created_at_unix,
                    "publication_state": entry.publication_state,
                    "resulting_manifest_id": entry.resulting_manifest_id,
                })).collect::<Vec<_>>(),
            })
        })
        .collect();
    Ok(Json(json!({
        "record_id": id,
        "manifest_id": manifest_id,
        "corrections": corrections,
    })))
}

pub(crate) async fn admin_delist(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
    headers: HeaderMap,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let _publication_guard = state.publication_lock.lock().await;
    let mut admin = load_admin_state();
    if !admin.delisted_ids.contains(&id) {
        admin.delisted_ids.push(id.clone());
    }
    admin.last_updated_unix = now_unix();
    save_admin_state(&admin).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    *state.admin_state.write().await = admin;
    reload_registry(&state).await.map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    let manifest_id = state.registry.read().await.manifest_id();
    let event = admin_audit_event(
        "record_delisted",
        &json!({"record_id": id, "action": "delist"}),
        vec![id],
        manifest_id,
    );
    append_best_effort_audit(&state, event).await;
    Ok(Json(json!({ "ok": true })))
}

pub(crate) async fn admin_approve(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
    headers: HeaderMap,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let _publication_guard = state.publication_lock.lock().await;
    let mut admin = load_admin_state();
    admin.delisted_ids.retain(|delisted| delisted != &id);
    admin.last_updated_unix = now_unix();
    save_admin_state(&admin).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    *state.admin_state.write().await = admin;
    reload_registry(&state).await.map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    let manifest_id = state.registry.read().await.manifest_id();
    let event = admin_audit_event(
        "record_approved",
        &json!({"record_id": id, "action": "approve"}),
        vec![id],
        manifest_id,
    );
    append_best_effort_audit(&state, event).await;
    Ok(Json(json!({ "ok": true })))
}

pub(crate) async fn admin_reload(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let _publication_guard = state.publication_lock.lock().await;
    let admin = load_admin_state();
    *state.admin_state.write().await = admin.clone();
    let load_admin = admin.clone();
    let registry = tokio::task::spawn_blocking(move || load_registry(&load_admin))
        .await
        .map_err(|error| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "error": format!("Registry reload task failed: {}", error) })),
            )
        })?
        .map_err(|error| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "error": error })),
            )
        })?;
    let meta = data_meta_json(&registry);
    let manifest_id = registry.manifest_id();
    *state.registry.write().await = registry;
    *state.meta_cache.write().await = None;
    let event = admin_audit_event(
        "registry_reloaded",
        &json!({"action": "reload"}),
        vec![],
        manifest_id,
    );
    append_best_effort_audit(&state, event).await;
    Ok(Json(json!({ "ok": true, "meta": meta })))
}
