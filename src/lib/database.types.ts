
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "ai_conversations": {
                  Row: {
                    "created_at": string,"id": string,"scope_id": string | null,"scope_type": string | null,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"scope_id"?: string | null,"scope_type"?: string | null,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"scope_id"?: string | null,"scope_type"?: string | null,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_conversations_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_eval_cases": {
                  Row: {
                    "created_at": string,"created_by": string | null,"expect_no_source": boolean,"expected_source_id": string | null,"expected_source_type": string | null,"id": string,"last_result": Json | null,"last_run_at": string | null,"question": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"expect_no_source"?: boolean,"expected_source_id"?: string | null,"expected_source_type"?: string | null,"id"?: string,"last_result"?: Json | null,"last_run_at"?: string | null,"question": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"expect_no_source"?: boolean,"expected_source_id"?: string | null,"expected_source_type"?: string | null,"id"?: string,"last_result"?: Json | null,"last_run_at"?: string | null,"question"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_eval_cases_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_messages": {
                  Row: {
                    "citations": NonNullable<Json>,"content": string,"conversation_id": string,"created_at": string,"feedback": number | null,"id": string,"model": string | null,"role": string,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "citations"?: NonNullable<Json>,"content": string,"conversation_id": string,"created_at"?: string,"feedback"?: number | null,"id"?: string,"model"?: string | null,"role": string,"status"?: string,"user_id": string
                  }
                  Update: {
                    "citations"?: NonNullable<Json>,"content"?: string,"conversation_id"?: string,"created_at"?: string,"feedback"?: number | null,"id"?: string,"model"?: string | null,"role"?: string,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_messages_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "ai_conversations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_messages_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_settings": {
                  Row: {
                    "chat_model": string,"embedding_model": string,"enabled": boolean,"id": boolean,"instructions": string | null,"max_chunks": number,"min_similarity": number,"monthly_budget_usd": number,"price_embedding_mtok": number,"price_input_mtok": number,"price_output_mtok": number,"provider": string,"retention_days": number,"updated_at": string,"updated_by": string | null,"user_daily_messages": number
                  }
                  ComputedFields: never
                  Insert: {
                    "chat_model"?: string,"embedding_model"?: string,"enabled"?: boolean,"id"?: boolean,"instructions"?: string | null,"max_chunks"?: number,"min_similarity"?: number,"monthly_budget_usd"?: number,"price_embedding_mtok"?: number,"price_input_mtok"?: number,"price_output_mtok"?: number,"provider"?: string,"retention_days"?: number,"updated_at"?: string,"updated_by"?: string | null,"user_daily_messages"?: number
                  }
                  Update: {
                    "chat_model"?: string,"embedding_model"?: string,"enabled"?: boolean,"id"?: boolean,"instructions"?: string | null,"max_chunks"?: number,"min_similarity"?: number,"monthly_budget_usd"?: number,"price_embedding_mtok"?: number,"price_input_mtok"?: number,"price_output_mtok"?: number,"provider"?: string,"retention_days"?: number,"updated_at"?: string,"updated_by"?: string | null,"user_daily_messages"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_usage_events": {
                  Row: {
                    "correlation_id": string | null,"cost_usd": number,"created_at": string,"error": string | null,"estimated_cost_usd": number,"finished_at": string | null,"id": string,"input_tokens": number,"kind": string,"latency_ms": number | null,"model": string | null,"output_tokens": number,"status": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "correlation_id"?: string | null,"cost_usd"?: number,"created_at"?: string,"error"?: string | null,"estimated_cost_usd"?: number,"finished_at"?: string | null,"id"?: string,"input_tokens"?: number,"kind": string,"latency_ms"?: number | null,"model"?: string | null,"output_tokens"?: number,"status": string,"user_id"?: string | null
                  }
                  Update: {
                    "correlation_id"?: string | null,"cost_usd"?: number,"created_at"?: string,"error"?: string | null,"estimated_cost_usd"?: number,"finished_at"?: string | null,"id"?: string,"input_tokens"?: number,"kind"?: string,"latency_ms"?: number | null,"model"?: string | null,"output_tokens"?: number,"status"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_usage_events_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"assessment_attempts": {
                  Row: {
                    "answers": NonNullable<Json>,"assessment_id": string,"course_id": string,"id": string,"passed": boolean,"score": number,"submitted_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answers": NonNullable<Json>,"assessment_id": string,"course_id": string,"id"?: string,"passed": boolean,"score": number,"submitted_at"?: string,"user_id": string
                  }
                  Update: {
                    "answers"?: NonNullable<Json>,"assessment_id"?: string,"course_id"?: string,"id"?: string,"passed"?: boolean,"score"?: number,"submitted_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "assessment_attempts_assessment_id_fkey"
      columns: ["assessment_id"]
isOneToOne: false
      referencedRelation: "assessments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assessment_attempts_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assessment_attempts_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"assessment_questions": {
                  Row: {
                    "assessment_id": string,"correct_index": number,"id": string,"options": NonNullable<Json>,"position": number,"prompt": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assessment_id": string,"correct_index": number,"id"?: string,"options": NonNullable<Json>,"position": number,"prompt": string
                  }
                  Update: {
                    "assessment_id"?: string,"correct_index"?: number,"id"?: string,"options"?: NonNullable<Json>,"position"?: number,"prompt"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "assessment_questions_assessment_id_fkey"
      columns: ["assessment_id"]
isOneToOne: false
      referencedRelation: "assessments"
      referencedColumns: ["id"]
    }
                  ]
                },"assessments": {
                  Row: {
                    "course_id": string,"created_at": string,"created_by": string | null,"id": string,"max_attempts": number,"min_score": number,"status": string,"title": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "course_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"max_attempts"?: number,"min_score"?: number,"status"?: string,"title"?: string,"version": number
                  }
                  Update: {
                    "course_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"max_attempts"?: number,"min_score"?: number,"status"?: string,"title"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "assessments_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assessments_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"actor_id": string | null,"correlation_id": string | null,"created_at": string,"entity": string,"entity_id": string | null,"franchise_id": string | null,"id": number,"summary": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"correlation_id"?: string | null,"created_at"?: string,"entity": string,"entity_id"?: string | null,"franchise_id"?: string | null,"id"?: never,"summary"?: NonNullable<Json>
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"correlation_id"?: string | null,"created_at"?: string,"entity"?: string,"entity_id"?: string | null,"franchise_id"?: string | null,"id"?: never,"summary"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"banners": {
                  Row: {
                    "created_at": string,"created_by": string | null,"ends_at": string | null,"id": string,"image_path": string | null,"link_label": string | null,"link_route": string | null,"position": number,"starts_at": string,"status": string,"subtitle": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"ends_at"?: string | null,"id"?: string,"image_path"?: string | null,"link_label"?: string | null,"link_route"?: string | null,"position"?: number,"starts_at"?: string,"status"?: string,"subtitle"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"ends_at"?: string | null,"id"?: string,"image_path"?: string | null,"link_label"?: string | null,"link_route"?: string | null,"position"?: number,"starts_at"?: string,"status"?: string,"subtitle"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "banners_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"brand_kit_activity_logs": {
                  Row: {
                    "action": string,"asset_id": string | null,"created_at": string,"id": number,"metadata": NonNullable<Json>,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"asset_id"?: string | null,"created_at"?: string,"id"?: never,"metadata"?: NonNullable<Json>,"user_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"asset_id"?: string | null,"created_at"?: string,"id"?: never,"metadata"?: NonNullable<Json>,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "brand_kit_activity_logs_asset_id_fkey"
      columns: ["asset_id"]
isOneToOne: false
      referencedRelation: "brand_kit_assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "brand_kit_activity_logs_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"brand_kit_asset_versions": {
                  Row: {
                    "asset_id": string,"change_description": string | null,"created_at": string,"created_by": string | null,"file_size": number | null,"id": string,"sha256": string | null,"storage_path": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_id": string,"change_description"?: string | null,"created_at"?: string,"created_by"?: string | null,"file_size"?: number | null,"id"?: string,"sha256"?: string | null,"storage_path"?: string | null,"version": number
                  }
                  Update: {
                    "asset_id"?: string,"change_description"?: string | null,"created_at"?: string,"created_by"?: string | null,"file_size"?: number | null,"id"?: string,"sha256"?: string | null,"storage_path"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "brand_kit_asset_versions_asset_id_fkey"
      columns: ["asset_id"]
isOneToOne: false
      referencedRelation: "brand_kit_assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "brand_kit_asset_versions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"brand_kit_assets": {
                  Row: {
                    "ai_reference_enabled": boolean,"approved_at": string | null,"approved_by": string | null,"asset_type": string,"carousel_group_id": string | null,"carousel_position": number | null,"catalog_id": string | null,"category_id": string,"created_at": string,"created_by": string | null,"description": string | null,"file_size": number | null,"height": number | null,"id": string,"is_featured": boolean,"metadata": NonNullable<Json>,"mime_type": string | null,"sha256": string | null,"slug": string | null,"sort_order": number,"source": string | null,"status": string,"storage_path": string | null,"tags": (string)[],"thumbnail_path": string | null,"title": string,"updated_at": string,"version": number,"visibility": string,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_reference_enabled"?: boolean,"approved_at"?: string | null,"approved_by"?: string | null,"asset_type"?: string,"carousel_group_id"?: string | null,"carousel_position"?: number | null,"catalog_id"?: string | null,"category_id": string,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"file_size"?: number | null,"height"?: number | null,"id"?: string,"is_featured"?: boolean,"metadata"?: NonNullable<Json>,"mime_type"?: string | null,"sha256"?: string | null,"slug"?: string | null,"sort_order"?: number,"source"?: string | null,"status"?: string,"storage_path"?: string | null,"tags"?: (string)[],"thumbnail_path"?: string | null,"title": string,"updated_at"?: string,"version"?: number,"visibility"?: string,"width"?: number | null
                  }
                  Update: {
                    "ai_reference_enabled"?: boolean,"approved_at"?: string | null,"approved_by"?: string | null,"asset_type"?: string,"carousel_group_id"?: string | null,"carousel_position"?: number | null,"catalog_id"?: string | null,"category_id"?: string,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"file_size"?: number | null,"height"?: number | null,"id"?: string,"is_featured"?: boolean,"metadata"?: NonNullable<Json>,"mime_type"?: string | null,"sha256"?: string | null,"slug"?: string | null,"sort_order"?: number,"source"?: string | null,"status"?: string,"storage_path"?: string | null,"tags"?: (string)[],"thumbnail_path"?: string | null,"title"?: string,"updated_at"?: string,"version"?: number,"visibility"?: string,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "brand_kit_assets_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "brand_kit_assets_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "brand_kit_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "brand_kit_assets_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"brand_kit_categories": {
                  Row: {
                    "created_at": string,"description": string | null,"icon": string | null,"id": string,"is_active": boolean,"name": string,"parent_id": string | null,"slug": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"icon"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"parent_id"?: string | null,"slug": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"icon"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"parent_id"?: string | null,"slug"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "brand_kit_categories_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "brand_kit_categories"
      referencedColumns: ["id"]
    }
                  ]
                },"brand_kit_versions": {
                  Row: {
                    "colors": NonNullable<Json>,"created_at": string,"created_by": string | null,"fonts": (string)[],"id": string,"logos": NonNullable<Json>,"mandatory_text": string | null,"notes": string | null,"published_at": string | null,"published_by": string | null,"status": string,"updated_at": string,"version": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "colors"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"fonts"?: (string)[],"id"?: string,"logos"?: NonNullable<Json>,"mandatory_text"?: string | null,"notes"?: string | null,"published_at"?: string | null,"published_by"?: string | null,"status"?: string,"updated_at"?: string,"version"?: number | null
                  }
                  Update: {
                    "colors"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"fonts"?: (string)[],"id"?: string,"logos"?: NonNullable<Json>,"mandatory_text"?: string | null,"notes"?: string | null,"published_at"?: string | null,"published_by"?: string | null,"status"?: string,"updated_at"?: string,"version"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "brand_kit_versions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "brand_kit_versions_published_by_fkey"
      columns: ["published_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"campaign_assets": {
                  Row: {
                    "campaign_id": string,"created_at": string,"created_by": string | null,"file_name": string,"format": string | null,"id": string,"mime": string,"position": number,"scan_status": string,"size_bytes": number,"storage_path": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign_id": string,"created_at"?: string,"created_by"?: string | null,"file_name": string,"format"?: string | null,"id"?: string,"mime": string,"position"?: number,"scan_status"?: string,"size_bytes": number,"storage_path": string,"title": string
                  }
                  Update: {
                    "campaign_id"?: string,"created_at"?: string,"created_by"?: string | null,"file_name"?: string,"format"?: string | null,"id"?: string,"mime"?: string,"position"?: number,"scan_status"?: string,"size_bytes"?: number,"storage_path"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "campaign_assets_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "campaign_assets_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"campaigns": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"approved_hash": string | null,"audience_type": string,"captions": string | null,"created_at": string,"created_by": string | null,"cta_text": string | null,"description": string | null,"ends_at": string | null,"generation_job_id": string | null,"id": string,"instructions": string | null,"objective": string | null,"origin": string,"published_at": string | null,"review_note": string | null,"review_status": string | null,"starts_at": string,"status": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"approved_hash"?: string | null,"audience_type": string,"captions"?: string | null,"created_at"?: string,"created_by"?: string | null,"cta_text"?: string | null,"description"?: string | null,"ends_at"?: string | null,"generation_job_id"?: string | null,"id"?: string,"instructions"?: string | null,"objective"?: string | null,"origin"?: string,"published_at"?: string | null,"review_note"?: string | null,"review_status"?: string | null,"starts_at"?: string,"status"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"approved_hash"?: string | null,"audience_type"?: string,"captions"?: string | null,"created_at"?: string,"created_by"?: string | null,"cta_text"?: string | null,"description"?: string | null,"ends_at"?: string | null,"generation_job_id"?: string | null,"id"?: string,"instructions"?: string | null,"objective"?: string | null,"origin"?: string,"published_at"?: string | null,"review_note"?: string | null,"review_status"?: string | null,"starts_at"?: string,"status"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "campaigns_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "campaigns_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "campaigns_generation_job_id_fkey"
      columns: ["generation_job_id"]
isOneToOne: true
      referencedRelation: "generation_jobs"
      referencedColumns: ["id"]
    }
                  ]
                },"certificates": {
                  Row: {
                    "attempt_id": string | null,"code": string,"course_id": string,"id": string,"issued_at": string,"score": number | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempt_id"?: string | null,"code": string,"course_id": string,"id"?: string,"issued_at"?: string,"score"?: number | null,"user_id": string
                  }
                  Update: {
                    "attempt_id"?: string | null,"code"?: string,"course_id"?: string,"id"?: string,"issued_at"?: string,"score"?: number | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "certificates_attempt_id_fkey"
      columns: ["attempt_id"]
isOneToOne: false
      referencedRelation: "assessment_attempts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "certificates_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "certificates_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"content_audiences": {
                  Row: {
                    "content_id": string,"content_type": string,"created_at": string,"id": string,"kind": string,"target_id": string | null,"target_role": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "content_id": string,"content_type": string,"created_at"?: string,"id"?: string,"kind": string,"target_id"?: string | null,"target_role"?: string | null
                  }
                  Update: {
                    "content_id"?: string,"content_type"?: string,"created_at"?: string,"id"?: string,"kind"?: string,"target_id"?: string | null,"target_role"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "content_audiences_target_role_fkey"
      columns: ["target_role"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["key"]
    }
                  ]
                },"course_modules": {
                  Row: {
                    "course_id": string,"id": string,"position": number,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "course_id": string,"id"?: string,"position"?: number,"title": string
                  }
                  Update: {
                    "course_id"?: string,"id"?: string,"position"?: number,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "course_modules_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    }
                  ]
                },"course_prerequisites": {
                  Row: {
                    "course_id": string,"requires_course_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "course_id": string,"requires_course_id": string
                  }
                  Update: {
                    "course_id"?: string,"requires_course_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "course_prerequisites_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "course_prerequisites_requires_course_id_fkey"
      columns: ["requires_course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    }
                  ]
                },"courses": {
                  Row: {
                    "cover_path": string | null,"created_at": string,"created_by": string | null,"description": string | null,"id": string,"position": number,"published_at": string | null,"required": boolean,"status": string,"title": string,"track": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cover_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"position"?: number,"published_at"?: string | null,"required"?: boolean,"status"?: string,"title": string,"track"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "cover_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"position"?: number,"published_at"?: string | null,"required"?: boolean,"status"?: string,"title"?: string,"track"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "courses_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"departments": {
                  Row: {
                    "active": boolean,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"id"?: string,"name": string
                  }
                  Update: {
                    "active"?: boolean,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"document_categories": {
                  Row: {
                    "id": string,"name": string,"position": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"name": string,"position"?: number
                  }
                  Update: {
                    "id"?: string,"name"?: string,"position"?: number
                  }
                  Relationships: [
                    
                  ]
                },"document_reads": {
                  Row: {
                    "document_version_id": string,"read_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "document_version_id": string,"read_at"?: string,"user_id": string
                  }
                  Update: {
                    "document_version_id"?: string,"read_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "document_reads_document_version_id_fkey"
      columns: ["document_version_id"]
isOneToOne: false
      referencedRelation: "document_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "document_reads_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"document_versions": {
                  Row: {
                    "created_at": string,"created_by": string | null,"document_id": string,"file_name": string,"id": string,"mime": string,"notes": string | null,"requires_read": boolean,"scan_status": string,"size_bytes": number,"storage_path": string,"valid_from": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"document_id": string,"file_name": string,"id"?: string,"mime": string,"notes"?: string | null,"requires_read"?: boolean,"scan_status"?: string,"size_bytes": number,"storage_path": string,"valid_from"?: string,"version": number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"document_id"?: string,"file_name"?: string,"id"?: string,"mime"?: string,"notes"?: string | null,"requires_read"?: boolean,"scan_status"?: string,"size_bytes"?: number,"storage_path"?: string,"valid_from"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "document_versions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "document_versions_document_id_fkey"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "documents"
      referencedColumns: ["id"]
    }
                  ]
                },"documents": {
                  Row: {
                    "category_id": string | null,"created_at": string,"created_by": string | null,"current_version_id": string | null,"description": string | null,"id": string,"meeting_date": string | null,"published_at": string | null,"status": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"current_version_id"?: string | null,"description"?: string | null,"id"?: string,"meeting_date"?: string | null,"published_at"?: string | null,"status"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "category_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"current_version_id"?: string | null,"description"?: string | null,"id"?: string,"meeting_date"?: string | null,"published_at"?: string | null,"status"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "documents_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "document_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documents_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documents_current_version_fk"
      columns: ["current_version_id"]
isOneToOne: false
      referencedRelation: "document_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"download_events": {
                  Row: {
                    "content_id": string,"content_type": string,"created_at": string,"id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content_id": string,"content_type": string,"created_at"?: string,"id"?: string,"user_id"?: string
                  }
                  Update: {
                    "content_id"?: string,"content_type"?: string,"created_at"?: string,"id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "download_events_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"editorial_configs": {
                  Row: {
                    "audience": NonNullable<Json>,"campaign_audience_type": string | null,"enabled": boolean,"instructions": string | null,"kind": string,"monthly_budget_usd": number,"run_time": string,"template_ids": (string)[],"themes": (string)[],"tone": string | null,"updated_at": string,"updated_by": string | null,"weekdays": (number)[],"weekly_limit": number
                  }
                  ComputedFields: never
                  Insert: {
                    "audience"?: NonNullable<Json>,"campaign_audience_type"?: string | null,"enabled"?: boolean,"instructions"?: string | null,"kind": string,"monthly_budget_usd"?: number,"run_time"?: string,"template_ids"?: (string)[],"themes"?: (string)[],"tone"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"weekdays": (number)[],"weekly_limit": number
                  }
                  Update: {
                    "audience"?: NonNullable<Json>,"campaign_audience_type"?: string | null,"enabled"?: boolean,"instructions"?: string | null,"kind"?: string,"monthly_budget_usd"?: number,"run_time"?: string,"template_ids"?: (string)[],"themes"?: (string)[],"tone"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"weekdays"?: (number)[],"weekly_limit"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "editorial_configs_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"favorites": {
                  Row: {
                    "content_id": string,"content_type": string,"created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content_id": string,"content_type": string,"created_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "content_id"?: string,"content_type"?: string,"created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "favorites_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"feed_post_versions": {
                  Row: {
                    "author_id": string | null,"body": string,"created_at": string,"cta_label": string | null,"cta_route": string | null,"id": string,"must_read": boolean,"post_id": string,"post_type": string,"title": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body": string,"created_at"?: string,"cta_label"?: string | null,"cta_route"?: string | null,"id"?: string,"must_read"?: boolean,"post_id": string,"post_type"?: string,"title": string,"version": number
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: string,"created_at"?: string,"cta_label"?: string | null,"cta_route"?: string | null,"id"?: string,"must_read"?: boolean,"post_id"?: string,"post_type"?: string,"title"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "feed_post_versions_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "feed_post_versions_post_id_fkey"
      columns: ["post_id"]
isOneToOne: false
      referencedRelation: "feed_posts"
      referencedColumns: ["id"]
    }
                  ]
                },"feed_posts": {
                  Row: {
                    "approved_version_id": string | null,"created_at": string,"created_by": string | null,"current_version_id": string | null,"generation_job_id": string | null,"id": string,"origin": string,"pinned": boolean,"publish_at": string | null,"published_at": string | null,"published_version_id": string | null,"review_note": string | null,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_version_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"current_version_id"?: string | null,"generation_job_id"?: string | null,"id"?: string,"origin"?: string,"pinned"?: boolean,"publish_at"?: string | null,"published_at"?: string | null,"published_version_id"?: string | null,"review_note"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "approved_version_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"current_version_id"?: string | null,"generation_job_id"?: string | null,"id"?: string,"origin"?: string,"pinned"?: boolean,"publish_at"?: string | null,"published_at"?: string | null,"published_version_id"?: string | null,"review_note"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "feed_posts_approved_fk"
      columns: ["approved_version_id"]
isOneToOne: false
      referencedRelation: "feed_post_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "feed_posts_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "feed_posts_current_fk"
      columns: ["current_version_id"]
isOneToOne: false
      referencedRelation: "feed_post_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "feed_posts_generation_job_id_fkey"
      columns: ["generation_job_id"]
isOneToOne: true
      referencedRelation: "generation_jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "feed_posts_published_fk"
      columns: ["published_version_id"]
isOneToOne: false
      referencedRelation: "feed_post_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"feed_reads": {
                  Row: {
                    "post_version_id": string,"read_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "post_version_id": string,"read_at"?: string,"user_id": string
                  }
                  Update: {
                    "post_version_id"?: string,"read_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "feed_reads_post_version_id_fkey"
      columns: ["post_version_id"]
isOneToOne: false
      referencedRelation: "feed_post_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "feed_reads_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"franchise_contracts": {
                  Row: {
                    "created_at": string,"file_name": string,"franchise_id": string,"id": string,"mime": string,"size_bytes": number,"storage_path": string,"uploaded_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"file_name": string,"franchise_id": string,"id"?: string,"mime": string,"size_bytes": number,"storage_path": string,"uploaded_by"?: string | null,"version": number
                  }
                  Update: {
                    "created_at"?: string,"file_name"?: string,"franchise_id"?: string,"id"?: string,"mime"?: string,"size_bytes"?: number,"storage_path"?: string,"uploaded_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "franchise_contracts_franchise_id_fkey"
      columns: ["franchise_id"]
isOneToOne: false
      referencedRelation: "franchises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "franchise_contracts_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"franchise_private": {
                  Row: {
                    "cpf": string | null,"franchise_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cpf"?: string | null,"franchise_id": string,"updated_at"?: string
                  }
                  Update: {
                    "cpf"?: string | null,"franchise_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "franchise_private_franchise_id_fkey"
      columns: ["franchise_id"]
isOneToOne: true
      referencedRelation: "franchises"
      referencedColumns: ["id"]
    }
                  ]
                },"franchise_territories": {
                  Row: {
                    "created_at": string,"exclusive": boolean,"franchise_id": string,"territory_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"exclusive"?: boolean,"franchise_id": string,"territory_id": string
                  }
                  Update: {
                    "created_at"?: string,"exclusive"?: boolean,"franchise_id"?: string,"territory_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "franchise_territories_franchise_id_fkey"
      columns: ["franchise_id"]
isOneToOne: false
      referencedRelation: "franchises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "franchise_territories_territory_id_fkey"
      columns: ["territory_id"]
isOneToOne: false
      referencedRelation: "territories"
      referencedColumns: ["id"]
    }
                  ]
                },"franchises": {
                  Row: {
                    "activated_on": string | null,"address": string | null,"city": string | null,"cnpj": string | null,"contact_email": string | null,"contact_phone": string | null,"contract_signed_on": string | null,"created_at": string,"id": string,"legal_name": string | null,"logo_path": string | null,"name": string,"postal_code": string | null,"region_id": string | null,"state": string | null,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activated_on"?: string | null,"address"?: string | null,"city"?: string | null,"cnpj"?: string | null,"contact_email"?: string | null,"contact_phone"?: string | null,"contract_signed_on"?: string | null,"created_at"?: string,"id"?: string,"legal_name"?: string | null,"logo_path"?: string | null,"name": string,"postal_code"?: string | null,"region_id"?: string | null,"state"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "activated_on"?: string | null,"address"?: string | null,"city"?: string | null,"cnpj"?: string | null,"contact_email"?: string | null,"contact_phone"?: string | null,"contract_signed_on"?: string | null,"created_at"?: string,"id"?: string,"legal_name"?: string | null,"logo_path"?: string | null,"name"?: string,"postal_code"?: string | null,"region_id"?: string | null,"state"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "franchises_region_id_fkey"
      columns: ["region_id"]
isOneToOne: false
      referencedRelation: "regions"
      referencedColumns: ["id"]
    }
                  ]
                },"gallery_items": {
                  Row: {
                    "category": string,"created_at": string,"created_by": string | null,"description": string | null,"file_name": string,"format": string | null,"id": string,"kind": string | null,"mime": string,"poster_path": string | null,"published_at": string | null,"scan_status": string,"size_bytes": number,"status": string,"storage_path": string,"tags": (string)[],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: string,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"file_name": string,"format"?: string | null,"id"?: string,"kind"?: never,"mime": string,"poster_path"?: string | null,"published_at"?: string | null,"scan_status"?: string,"size_bytes": number,"status"?: string,"storage_path": string,"tags"?: (string)[],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "category"?: string,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"file_name"?: string,"format"?: string | null,"id"?: string,"kind"?: never,"mime"?: string,"poster_path"?: string | null,"published_at"?: string | null,"scan_status"?: string,"size_bytes"?: number,"status"?: string,"storage_path"?: string,"tags"?: (string)[],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "gallery_items_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"generation_attempts": {
                  Row: {
                    "attempt": number,"cost_usd": number,"created_at": string,"error": string | null,"estimated_cost_usd": number,"finished_at": string | null,"id": string,"input_tokens": number,"job_id": string,"kind": string,"latency_ms": number | null,"model": string | null,"output_tokens": number,"phase": string,"provider_id": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempt": number,"cost_usd"?: number,"created_at"?: string,"error"?: string | null,"estimated_cost_usd"?: number,"finished_at"?: string | null,"id"?: string,"input_tokens"?: number,"job_id": string,"kind": string,"latency_ms"?: number | null,"model"?: string | null,"output_tokens"?: number,"phase": string,"provider_id"?: string | null,"status"?: string
                  }
                  Update: {
                    "attempt"?: number,"cost_usd"?: number,"created_at"?: string,"error"?: string | null,"estimated_cost_usd"?: number,"finished_at"?: string | null,"id"?: string,"input_tokens"?: number,"job_id"?: string,"kind"?: string,"latency_ms"?: number | null,"model"?: string | null,"output_tokens"?: number,"phase"?: string,"provider_id"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "generation_attempts_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "generation_jobs"
      referencedColumns: ["id"]
    }
                  ]
                },"generation_jobs": {
                  Row: {
                    "attempts": number,"campaign_id": string | null,"cancel_requested": boolean,"config_snapshot": NonNullable<Json>,"cost_usd": number,"created_at": string,"error": string | null,"feed_post_id": string | null,"finished_at": string | null,"id": string,"kind": string,"lease_until": string | null,"max_attempts": number,"model": string | null,"next_attempt_at": string,"output": Json | null,"phase": string,"prompt_version": string | null,"requested_by": string | null,"started_at": string | null,"status": string,"trigger": string,"window_key": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"campaign_id"?: string | null,"cancel_requested"?: boolean,"config_snapshot": NonNullable<Json>,"cost_usd"?: number,"created_at"?: string,"error"?: string | null,"feed_post_id"?: string | null,"finished_at"?: string | null,"id"?: string,"kind": string,"lease_until"?: string | null,"max_attempts"?: number,"model"?: string | null,"next_attempt_at"?: string,"output"?: Json | null,"phase"?: string,"prompt_version"?: string | null,"requested_by"?: string | null,"started_at"?: string | null,"status"?: string,"trigger": string,"window_key": string
                  }
                  Update: {
                    "attempts"?: number,"campaign_id"?: string | null,"cancel_requested"?: boolean,"config_snapshot"?: NonNullable<Json>,"cost_usd"?: number,"created_at"?: string,"error"?: string | null,"feed_post_id"?: string | null,"finished_at"?: string | null,"id"?: string,"kind"?: string,"lease_until"?: string | null,"max_attempts"?: number,"model"?: string | null,"next_attempt_at"?: string,"output"?: Json | null,"phase"?: string,"prompt_version"?: string | null,"requested_by"?: string | null,"started_at"?: string | null,"status"?: string,"trigger"?: string,"window_key"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "generation_jobs_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "generation_jobs_feed_post_id_fkey"
      columns: ["feed_post_id"]
isOneToOne: false
      referencedRelation: "feed_posts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "generation_jobs_kind_fkey"
      columns: ["kind"]
isOneToOne: false
      referencedRelation: "editorial_configs"
      referencedColumns: ["kind"]
    },{
      foreignKeyName: "generation_jobs_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"invitations": {
                  Row: {
                    "accepted_at": string | null,"created_at": string,"email": string,"expires_at": string,"franchise_id": string | null,"id": string,"invited_by": string | null,"membership_id": string | null,"role_id": string,"status": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"created_at"?: string,"email": string,"expires_at"?: string,"franchise_id"?: string | null,"id"?: string,"invited_by"?: string | null,"membership_id"?: string | null,"role_id": string,"status"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "accepted_at"?: string | null,"created_at"?: string,"email"?: string,"expires_at"?: string,"franchise_id"?: string | null,"id"?: string,"invited_by"?: string | null,"membership_id"?: string | null,"role_id"?: string,"status"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitations_franchise_id_fkey"
      columns: ["franchise_id"]
isOneToOne: false
      referencedRelation: "franchises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_membership_id_fkey"
      columns: ["membership_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"knowledge_articles": {
                  Row: {
                    "body": string,"created_at": string,"created_by": string | null,"id": string,"status": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"status"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"status"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "knowledge_articles_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"knowledge_chunks": {
                  Row: {
                    "chunk_index": number,"content": string,"created_at": string,"document_version_id": string | null,"embedding": string,"embedding_model": string,"id": string,"page": number | null,"source_id": string,"source_type": string,"tokens": number
                  }
                  ComputedFields: never
                  Insert: {
                    "chunk_index": number,"content": string,"created_at"?: string,"document_version_id"?: string | null,"embedding": string,"embedding_model": string,"id"?: string,"page"?: number | null,"source_id": string,"source_type": string,"tokens"?: number
                  }
                  Update: {
                    "chunk_index"?: number,"content"?: string,"created_at"?: string,"document_version_id"?: string | null,"embedding"?: string,"embedding_model"?: string,"id"?: string,"page"?: number | null,"source_id"?: string,"source_type"?: string,"tokens"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "knowledge_chunks_document_version_id_fkey"
      columns: ["document_version_id"]
isOneToOne: false
      referencedRelation: "document_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"knowledge_index_runs": {
                  Row: {
                    "chunks": number,"cost_usd": number,"document_version_id": string | null,"error": string | null,"finished_at": string | null,"id": string,"source_id": string,"source_type": string,"started_at": string,"started_by": string | null,"status": string,"tokens": number
                  }
                  ComputedFields: never
                  Insert: {
                    "chunks"?: number,"cost_usd"?: number,"document_version_id"?: string | null,"error"?: string | null,"finished_at"?: string | null,"id"?: string,"source_id": string,"source_type": string,"started_at"?: string,"started_by"?: string | null,"status": string,"tokens"?: number
                  }
                  Update: {
                    "chunks"?: number,"cost_usd"?: number,"document_version_id"?: string | null,"error"?: string | null,"finished_at"?: string | null,"id"?: string,"source_id"?: string,"source_type"?: string,"started_at"?: string,"started_by"?: string | null,"status"?: string,"tokens"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "knowledge_index_runs_started_by_fkey"
      columns: ["started_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"lesson_materials": {
                  Row: {
                    "course_id": string,"created_at": string,"file_name": string,"id": string,"lesson_id": string,"mime": string,"size_bytes": number,"storage_path": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "course_id": string,"created_at"?: string,"file_name": string,"id"?: string,"lesson_id": string,"mime": string,"size_bytes": number,"storage_path": string,"title": string
                  }
                  Update: {
                    "course_id"?: string,"created_at"?: string,"file_name"?: string,"id"?: string,"lesson_id"?: string,"mime"?: string,"size_bytes"?: number,"storage_path"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lesson_materials_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lesson_materials_lesson_id_fkey"
      columns: ["lesson_id"]
isOneToOne: false
      referencedRelation: "lessons"
      referencedColumns: ["id"]
    }
                  ]
                },"lesson_progress": {
                  Row: {
                    "completed_at": string | null,"course_id": string,"lesson_id": string,"seconds_watched": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"course_id": string,"lesson_id": string,"seconds_watched"?: number,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "completed_at"?: string | null,"course_id"?: string,"lesson_id"?: string,"seconds_watched"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lesson_progress_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lesson_progress_lesson_id_fkey"
      columns: ["lesson_id"]
isOneToOne: false
      referencedRelation: "lessons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lesson_progress_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"lessons": {
                  Row: {
                    "captions_path": string | null,"content": string | null,"course_id": string,"created_at": string,"duration_seconds": number | null,"id": string,"module_id": string,"position": number,"title": string,"updated_at": string,"video_path": string | null,"video_provider": string
                  }
                  ComputedFields: never
                  Insert: {
                    "captions_path"?: string | null,"content"?: string | null,"course_id": string,"created_at"?: string,"duration_seconds"?: number | null,"id"?: string,"module_id": string,"position"?: number,"title": string,"updated_at"?: string,"video_path"?: string | null,"video_provider"?: string
                  }
                  Update: {
                    "captions_path"?: string | null,"content"?: string | null,"course_id"?: string,"created_at"?: string,"duration_seconds"?: number | null,"id"?: string,"module_id"?: string,"position"?: number,"title"?: string,"updated_at"?: string,"video_path"?: string | null,"video_provider"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lessons_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lessons_module_id_fkey"
      columns: ["module_id"]
isOneToOne: false
      referencedRelation: "course_modules"
      referencedColumns: ["id"]
    }
                  ]
                },"map_categories": {
                  Row: {
                    "active": boolean,"id": string,"included_type": string | null,"label": string,"position": number,"query": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"id"?: string,"included_type"?: string | null,"label": string,"position"?: number,"query": string
                  }
                  Update: {
                    "active"?: boolean,"id"?: string,"included_type"?: string | null,"label"?: string,"position"?: number,"query"?: string
                  }
                  Relationships: [
                    
                  ]
                },"map_settings": {
                  Row: {
                    "daily_budget_usd": number | null,"details_price_usd": number,"enabled": boolean,"id": boolean,"monthly_budget_usd": number,"overlap_mode": string,"provider": string,"search_price_usd": number,"updated_at": string,"updated_by": string | null,"user_daily_requests": number
                  }
                  ComputedFields: never
                  Insert: {
                    "daily_budget_usd"?: number | null,"details_price_usd"?: number,"enabled"?: boolean,"id"?: boolean,"monthly_budget_usd"?: number,"overlap_mode"?: string,"provider"?: string,"search_price_usd"?: number,"updated_at"?: string,"updated_by"?: string | null,"user_daily_requests"?: number
                  }
                  Update: {
                    "daily_budget_usd"?: number | null,"details_price_usd"?: number,"enabled"?: boolean,"id"?: boolean,"monthly_budget_usd"?: number,"overlap_mode"?: string,"provider"?: string,"search_price_usd"?: number,"updated_at"?: string,"updated_by"?: string | null,"user_daily_requests"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "map_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"map_usage_events": {
                  Row: {
                    "correlation_id": string | null,"cost_usd": number,"created_at": string,"error": string | null,"estimated_cost_usd": number,"finished_at": string | null,"franchise_id": string | null,"id": string,"kind": string,"latency_ms": number | null,"results": number | null,"status": string,"territory_id": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "correlation_id"?: string | null,"cost_usd"?: number,"created_at"?: string,"error"?: string | null,"estimated_cost_usd"?: number,"finished_at"?: string | null,"franchise_id"?: string | null,"id"?: string,"kind": string,"latency_ms"?: number | null,"results"?: number | null,"status": string,"territory_id"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "correlation_id"?: string | null,"cost_usd"?: number,"created_at"?: string,"error"?: string | null,"estimated_cost_usd"?: number,"finished_at"?: string | null,"franchise_id"?: string | null,"id"?: string,"kind"?: string,"latency_ms"?: number | null,"results"?: number | null,"status"?: string,"territory_id"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "map_usage_events_franchise_id_fkey"
      columns: ["franchise_id"]
isOneToOne: false
      referencedRelation: "franchises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "map_usage_events_territory_id_fkey"
      columns: ["territory_id"]
isOneToOne: false
      referencedRelation: "territories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "map_usage_events_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"material_request_files": {
                  Row: {
                    "created_at": string,"file_name": string,"id": string,"mime": string,"request_id": string,"role": string,"size_bytes": number,"storage_path": string,"uploaded_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"file_name": string,"id"?: string,"mime": string,"request_id": string,"role": string,"size_bytes": number,"storage_path": string,"uploaded_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"file_name"?: string,"id"?: string,"mime"?: string,"request_id"?: string,"role"?: string,"size_bytes"?: number,"storage_path"?: string,"uploaded_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "material_request_files_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "material_requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "material_request_files_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"material_request_messages": {
                  Row: {
                    "author_id": string | null,"body": string,"created_at": string,"id": string,"internal": boolean,"request_id": string,"status_to": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body": string,"created_at"?: string,"id"?: string,"internal"?: boolean,"request_id": string,"status_to"?: string | null
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: string,"created_at"?: string,"id"?: string,"internal"?: boolean,"request_id"?: string,"status_to"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "material_request_messages_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "material_request_messages_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "material_requests"
      referencedColumns: ["id"]
    }
                  ]
                },"material_requests": {
                  Row: {
                    "created_at": string,"deadline": string,"delivered_at": string | null,"description": string,"format_notes": string | null,"franchise_id": string,"id": string,"kind": string,"number": number,"requester_id": string,"status": string,"status_changed_at": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deadline": string,"delivered_at"?: string | null,"description": string,"format_notes"?: string | null,"franchise_id": string,"id"?: string,"kind": string,"number"?: never,"requester_id": string,"status"?: string,"status_changed_at"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"deadline"?: string,"delivered_at"?: string | null,"description"?: string,"format_notes"?: string | null,"franchise_id"?: string,"id"?: string,"kind"?: string,"number"?: never,"requester_id"?: string,"status"?: string,"status_changed_at"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "material_requests_franchise_id_fkey"
      columns: ["franchise_id"]
isOneToOne: false
      referencedRelation: "franchises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "material_requests_requester_id_fkey"
      columns: ["requester_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"memberships": {
                  Row: {
                    "activated_at": string | null,"created_at": string,"created_by": string | null,"franchise_id": string | null,"id": string,"revoked_at": string | null,"revoked_by": string | null,"role_id": string,"status": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activated_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"franchise_id"?: string | null,"id"?: string,"revoked_at"?: string | null,"revoked_by"?: string | null,"role_id": string,"status"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "activated_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"franchise_id"?: string | null,"id"?: string,"revoked_at"?: string | null,"revoked_by"?: string | null,"role_id"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "memberships_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "memberships_franchise_id_fkey"
      columns: ["franchise_id"]
isOneToOne: false
      referencedRelation: "franchises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "memberships_revoked_by_fkey"
      columns: ["revoked_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "memberships_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "memberships_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_deliveries": {
                  Row: {
                    "category": string,"channel": string,"created_at": string,"detail": string | null,"event_key": string,"id": number,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category": string,"channel"?: string,"created_at"?: string,"detail"?: string | null,"event_key": string,"id"?: never,"status": string,"user_id": string
                  }
                  Update: {
                    "category"?: string,"channel"?: string,"created_at"?: string,"detail"?: string | null,"event_key"?: string,"id"?: never,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_deliveries_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_preferences": {
                  Row: {
                    "category": string,"inbox_enabled": boolean,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category": string,"inbox_enabled"?: boolean,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "category"?: string,"inbox_enabled"?: boolean,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_preferences_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string | null,"created_at": string,"deep_link": string | null,"event_key": string,"id": string,"read_at": string | null,"title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"deep_link"?: string | null,"event_key": string,"id"?: string,"read_at"?: string | null,"title": string,"user_id": string
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"deep_link"?: string | null,"event_key"?: string,"id"?: string,"read_at"?: string | null,"title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"onboarding_assignments": {
                  Row: {
                    "assigned_by": string | null,"completed_at": string | null,"created_at": string,"franchise_id": string,"id": string,"owner_id": string | null,"start_date": string,"status": string,"template_version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_by"?: string | null,"completed_at"?: string | null,"created_at"?: string,"franchise_id": string,"id"?: string,"owner_id"?: string | null,"start_date"?: string,"status"?: string,"template_version_id": string
                  }
                  Update: {
                    "assigned_by"?: string | null,"completed_at"?: string | null,"created_at"?: string,"franchise_id"?: string,"id"?: string,"owner_id"?: string | null,"start_date"?: string,"status"?: string,"template_version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "onboarding_assignments_assigned_by_fkey"
      columns: ["assigned_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "onboarding_assignments_franchise_id_fkey"
      columns: ["franchise_id"]
isOneToOne: false
      referencedRelation: "franchises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "onboarding_assignments_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "onboarding_assignments_template_version_id_fkey"
      columns: ["template_version_id"]
isOneToOne: false
      referencedRelation: "onboarding_template_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"onboarding_progress": {
                  Row: {
                    "assignment_id": string,"completed_at": string | null,"completed_by": string | null,"evidence_name": string | null,"evidence_path": string | null,"note": string | null,"review_note": string | null,"status": string,"step_id": string,"updated_at": string,"validated_at": string | null,"validated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "assignment_id": string,"completed_at"?: string | null,"completed_by"?: string | null,"evidence_name"?: string | null,"evidence_path"?: string | null,"note"?: string | null,"review_note"?: string | null,"status": string,"step_id": string,"updated_at"?: string,"validated_at"?: string | null,"validated_by"?: string | null
                  }
                  Update: {
                    "assignment_id"?: string,"completed_at"?: string | null,"completed_by"?: string | null,"evidence_name"?: string | null,"evidence_path"?: string | null,"note"?: string | null,"review_note"?: string | null,"status"?: string,"step_id"?: string,"updated_at"?: string,"validated_at"?: string | null,"validated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "onboarding_progress_assignment_id_fkey"
      columns: ["assignment_id"]
isOneToOne: false
      referencedRelation: "onboarding_assignments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "onboarding_progress_completed_by_fkey"
      columns: ["completed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "onboarding_progress_step_id_fkey"
      columns: ["step_id"]
isOneToOne: false
      referencedRelation: "onboarding_steps"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "onboarding_progress_validated_by_fkey"
      columns: ["validated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"onboarding_steps": {
                  Row: {
                    "description": string | null,"due_days": number | null,"id": string,"link_id": string | null,"link_type": string,"needs_evidence": boolean,"phase": string,"position": number,"required": boolean,"title": string,"version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "description"?: string | null,"due_days"?: number | null,"id"?: string,"link_id"?: string | null,"link_type"?: string,"needs_evidence"?: boolean,"phase": string,"position": number,"required"?: boolean,"title": string,"version_id": string
                  }
                  Update: {
                    "description"?: string | null,"due_days"?: number | null,"id"?: string,"link_id"?: string | null,"link_type"?: string,"needs_evidence"?: boolean,"phase"?: string,"position"?: number,"required"?: boolean,"title"?: string,"version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "onboarding_steps_version_id_fkey"
      columns: ["version_id"]
isOneToOne: false
      referencedRelation: "onboarding_template_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"onboarding_template_versions": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"template_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"template_id": string,"version": number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"template_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "onboarding_template_versions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "onboarding_template_versions_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "onboarding_templates"
      referencedColumns: ["id"]
    }
                  ]
                },"onboarding_templates": {
                  Row: {
                    "archived": boolean,"created_at": string,"created_by": string | null,"description": string | null,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived"?: boolean,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"name": string
                  }
                  Update: {
                    "archived"?: boolean,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "onboarding_templates_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"opportunity_favorites": {
                  Row: {
                    "created_at": string,"franchise_id": string,"place_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"franchise_id": string,"place_id": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"franchise_id"?: string,"place_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "opportunity_favorites_franchise_id_fkey"
      columns: ["franchise_id"]
isOneToOne: false
      referencedRelation: "franchises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_favorites_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"opportunity_notes": {
                  Row: {
                    "author_id": string | null,"body": string,"created_at": string,"franchise_id": string,"id": string,"place_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body": string,"created_at"?: string,"franchise_id": string,"id"?: string,"place_id": string,"updated_at"?: string
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: string,"created_at"?: string,"franchise_id"?: string,"id"?: string,"place_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "opportunity_notes_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_notes_franchise_id_fkey"
      columns: ["franchise_id"]
isOneToOne: false
      referencedRelation: "franchises"
      referencedColumns: ["id"]
    }
                  ]
                },"opportunity_sightings": {
                  Row: {
                    "first_seen_at": string,"franchise_id": string,"last_seen_at": string,"place_id": string,"territory_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "first_seen_at"?: string,"franchise_id": string,"last_seen_at"?: string,"place_id": string,"territory_id": string
                  }
                  Update: {
                    "first_seen_at"?: string,"franchise_id"?: string,"last_seen_at"?: string,"place_id"?: string,"territory_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "opportunity_sightings_franchise_id_fkey"
      columns: ["franchise_id"]
isOneToOne: false
      referencedRelation: "franchises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_sightings_territory_id_fkey"
      columns: ["territory_id"]
isOneToOne: false
      referencedRelation: "territories"
      referencedColumns: ["id"]
    }
                  ]
                },"permissions": {
                  Row: {
                    "description": string,"key": string
                  }
                  ComputedFields: never
                  Insert: {
                    "description": string,"key": string
                  }
                  Update: {
                    "description"?: string,"key"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"full_name": string | null,"id": string,"phone": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"full_name"?: string | null,"id": string,"phone"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"full_name"?: string | null,"id"?: string,"phone"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"regions": {
                  Row: {
                    "created_at": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"role_permissions": {
                  Row: {
                    "permission_key": string,"role_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "permission_key": string,"role_id": string
                  }
                  Update: {
                    "permission_key"?: string,"role_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "role_permissions_permission_key_fkey"
      columns: ["permission_key"]
isOneToOne: false
      referencedRelation: "permissions"
      referencedColumns: ["key"]
    },{
      foreignKeyName: "role_permissions_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    }
                  ]
                },"roles": {
                  Row: {
                    "id": string,"key": string,"name": string,"rank": number,"scope": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"key": string,"name": string,"rank"?: number,"scope": string
                  }
                  Update: {
                    "id"?: string,"key"?: string,"name"?: string,"rank"?: number,"scope"?: string
                  }
                  Relationships: [
                    
                  ]
                },"satisfaction_reviews": {
                  Row: {
                    "comment": string | null,"created_at": string,"rating": number,"ticket_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "comment"?: string | null,"created_at"?: string,"rating": number,"ticket_id": string
                  }
                  Update: {
                    "comment"?: string | null,"created_at"?: string,"rating"?: number,"ticket_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "satisfaction_reviews_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: true
      referencedRelation: "tickets"
      referencedColumns: ["id"]
    }
                  ]
                },"sla_policies": {
                  Row: {
                    "first_response_hours": number,"priority": string,"resolution_hours": number
                  }
                  ComputedFields: never
                  Insert: {
                    "first_response_hours": number,"priority": string,"resolution_hours": number
                  }
                  Update: {
                    "first_response_hours"?: number,"priority"?: string,"resolution_hours"?: number
                  }
                  Relationships: [
                    
                  ]
                },"staff_departments": {
                  Row: {
                    "department_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "department_id": string,"user_id": string
                  }
                  Update: {
                    "department_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_departments_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_departments_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"studio_assets": {
                  Row: {
                    "created_at": string,"generation_id": string | null,"height": number | null,"id": string,"mime": string,"owner_id": string,"size_bytes": number,"source": string,"storage_path": string,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"generation_id"?: string | null,"height"?: number | null,"id"?: string,"mime": string,"owner_id"?: string,"size_bytes": number,"source": string,"storage_path": string,"width"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"generation_id"?: string | null,"height"?: number | null,"id"?: string,"mime"?: string,"owner_id"?: string,"size_bytes"?: number,"source"?: string,"storage_path"?: string,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "studio_assets_generation_fk"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "studio_generations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "studio_assets_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"studio_exports": {
                  Row: {
                    "content_hash": string,"created_at": string,"format": string,"franchise_id": string | null,"height": number,"id": string,"kind": string,"project_id": string | null,"size_bytes": number,"storage_path": string,"user_id": string | null,"version_id": string | null,"width": number
                  }
                  ComputedFields: never
                  Insert: {
                    "content_hash": string,"created_at"?: string,"format": string,"franchise_id"?: string | null,"height": number,"id"?: string,"kind": string,"project_id"?: string | null,"size_bytes": number,"storage_path": string,"user_id"?: string | null,"version_id"?: string | null,"width": number
                  }
                  Update: {
                    "content_hash"?: string,"created_at"?: string,"format"?: string,"franchise_id"?: string | null,"height"?: number,"id"?: string,"kind"?: string,"project_id"?: string | null,"size_bytes"?: number,"storage_path"?: string,"user_id"?: string | null,"version_id"?: string | null,"width"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "studio_exports_franchise_id_fkey"
      columns: ["franchise_id"]
isOneToOne: false
      referencedRelation: "franchises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "studio_exports_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "studio_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "studio_exports_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "studio_exports_version_id_fkey"
      columns: ["version_id"]
isOneToOne: false
      referencedRelation: "studio_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"studio_generations": {
                  Row: {
                    "correlation_id": string | null,"cost_usd": number,"created_at": string,"error": string | null,"estimated_cost_usd": number,"finished_at": string | null,"id": string,"images": number,"input_asset_id": string | null,"latency_ms": number | null,"mode": string,"model": string | null,"output_asset_id": string | null,"output_layers": Json | null,"project_id": string | null,"prompt": string | null,"provider_id": string | null,"status": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "correlation_id"?: string | null,"cost_usd"?: number,"created_at"?: string,"error"?: string | null,"estimated_cost_usd"?: number,"finished_at"?: string | null,"id"?: string,"images"?: number,"input_asset_id"?: string | null,"latency_ms"?: number | null,"mode": string,"model"?: string | null,"output_asset_id"?: string | null,"output_layers"?: Json | null,"project_id"?: string | null,"prompt"?: string | null,"provider_id"?: string | null,"status": string,"user_id"?: string | null
                  }
                  Update: {
                    "correlation_id"?: string | null,"cost_usd"?: number,"created_at"?: string,"error"?: string | null,"estimated_cost_usd"?: number,"finished_at"?: string | null,"id"?: string,"images"?: number,"input_asset_id"?: string | null,"latency_ms"?: number | null,"mode"?: string,"model"?: string | null,"output_asset_id"?: string | null,"output_layers"?: Json | null,"project_id"?: string | null,"prompt"?: string | null,"provider_id"?: string | null,"status"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "studio_generations_input_asset_id_fkey"
      columns: ["input_asset_id"]
isOneToOne: false
      referencedRelation: "studio_assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "studio_generations_output_asset_id_fkey"
      columns: ["output_asset_id"]
isOneToOne: false
      referencedRelation: "studio_assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "studio_generations_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "studio_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "studio_generations_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"studio_projects": {
                  Row: {
                    "composition": NonNullable<Json>,"content_hash": string,"converted_at": string | null,"created_at": string,"franchise_id": string | null,"id": string,"kind": string,"owner_id": string,"status": string,"template_version_id": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "composition": NonNullable<Json>,"content_hash": string,"converted_at"?: string | null,"created_at"?: string,"franchise_id"?: string | null,"id"?: string,"kind": string,"owner_id"?: string,"status"?: string,"template_version_id"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "composition"?: NonNullable<Json>,"content_hash"?: string,"converted_at"?: string | null,"created_at"?: string,"franchise_id"?: string | null,"id"?: string,"kind"?: string,"owner_id"?: string,"status"?: string,"template_version_id"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "studio_projects_franchise_id_fkey"
      columns: ["franchise_id"]
isOneToOne: false
      referencedRelation: "franchises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "studio_projects_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "studio_projects_template_version_id_fkey"
      columns: ["template_version_id"]
isOneToOne: false
      referencedRelation: "template_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"studio_reviews": {
                  Row: {
                    "created_at": string,"decision": string,"id": string,"note": string | null,"project_id": string,"reviewer_id": string | null,"version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"decision": string,"id"?: string,"note"?: string | null,"project_id": string,"reviewer_id"?: string | null,"version_id": string
                  }
                  Update: {
                    "created_at"?: string,"decision"?: string,"id"?: string,"note"?: string | null,"project_id"?: string,"reviewer_id"?: string | null,"version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "studio_reviews_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "studio_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "studio_reviews_reviewer_id_fkey"
      columns: ["reviewer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "studio_reviews_version_id_fkey"
      columns: ["version_id"]
isOneToOne: false
      referencedRelation: "studio_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"studio_settings": {
                  Row: {
                    "background_removal_verified": boolean,"enabled": boolean,"id": boolean,"image_model": string,"image_size": string,"monthly_budget_usd": number,"price_per_image_usd": number,"provider": string,"updated_at": string,"updated_by": string | null,"user_daily_generations": number
                  }
                  ComputedFields: never
                  Insert: {
                    "background_removal_verified"?: boolean,"enabled"?: boolean,"id"?: boolean,"image_model"?: string,"image_size"?: string,"monthly_budget_usd"?: number,"price_per_image_usd"?: number,"provider"?: string,"updated_at"?: string,"updated_by"?: string | null,"user_daily_generations"?: number
                  }
                  Update: {
                    "background_removal_verified"?: boolean,"enabled"?: boolean,"id"?: boolean,"image_model"?: string,"image_size"?: string,"monthly_budget_usd"?: number,"price_per_image_usd"?: number,"provider"?: string,"updated_at"?: string,"updated_by"?: string | null,"user_daily_generations"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "studio_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"studio_versions": {
                  Row: {
                    "composition": NonNullable<Json>,"content_hash": string,"created_at": string,"created_by": string | null,"id": string,"kind": string,"preview_path": string | null,"project_id": string,"reason": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "composition": NonNullable<Json>,"content_hash": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind": string,"preview_path"?: string | null,"project_id": string,"reason": string,"version": number
                  }
                  Update: {
                    "composition"?: NonNullable<Json>,"content_hash"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: string,"preview_path"?: string | null,"project_id"?: string,"reason"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "studio_versions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "studio_versions_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "studio_projects"
      referencedColumns: ["id"]
    }
                  ]
                },"suggestion_attachments": {
                  Row: {
                    "created_at": string,"file_name": string,"id": string,"internal": boolean,"mime": string,"size_bytes": number,"storage_path": string,"suggestion_id": string,"uploaded_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"file_name": string,"id"?: string,"internal"?: boolean,"mime": string,"size_bytes": number,"storage_path": string,"suggestion_id": string,"uploaded_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"file_name"?: string,"id"?: string,"internal"?: boolean,"mime"?: string,"size_bytes"?: number,"storage_path"?: string,"suggestion_id"?: string,"uploaded_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "suggestion_attachments_suggestion_id_fkey"
      columns: ["suggestion_id"]
isOneToOne: false
      referencedRelation: "suggestions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "suggestion_attachments_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"suggestion_categories": {
                  Row: {
                    "active": boolean,"id": string,"name": string,"position": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"id"?: string,"name": string,"position"?: number
                  }
                  Update: {
                    "active"?: boolean,"id"?: string,"name"?: string,"position"?: number
                  }
                  Relationships: [
                    
                  ]
                },"suggestion_events": {
                  Row: {
                    "actor_id": string | null,"created_at": string,"data": NonNullable<Json>,"event": string,"id": number,"internal": boolean,"suggestion_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"event": string,"id"?: never,"internal"?: boolean,"suggestion_id": string
                  }
                  Update: {
                    "actor_id"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"event"?: string,"id"?: never,"internal"?: boolean,"suggestion_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "suggestion_events_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "suggestion_events_suggestion_id_fkey"
      columns: ["suggestion_id"]
isOneToOne: false
      referencedRelation: "suggestions"
      referencedColumns: ["id"]
    }
                  ]
                },"suggestion_messages": {
                  Row: {
                    "author_id": string | null,"body": string,"created_at": string,"id": string,"internal": boolean,"suggestion_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body": string,"created_at"?: string,"id"?: string,"internal"?: boolean,"suggestion_id": string
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: string,"created_at"?: string,"id"?: string,"internal"?: boolean,"suggestion_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "suggestion_messages_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "suggestion_messages_suggestion_id_fkey"
      columns: ["suggestion_id"]
isOneToOne: false
      referencedRelation: "suggestions"
      referencedColumns: ["id"]
    }
                  ]
                },"suggestions": {
                  Row: {
                    "assignee_id": string | null,"author_id": string,"category_id": string,"created_at": string,"description": string,"franchise_id": string,"id": string,"number": number,"priority": string | null,"status": string,"status_changed_at": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assignee_id"?: string | null,"author_id": string,"category_id": string,"created_at"?: string,"description": string,"franchise_id": string,"id"?: string,"number"?: never,"priority"?: string | null,"status"?: string,"status_changed_at"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "assignee_id"?: string | null,"author_id"?: string,"category_id"?: string,"created_at"?: string,"description"?: string,"franchise_id"?: string,"id"?: string,"number"?: never,"priority"?: string | null,"status"?: string,"status_changed_at"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "suggestions_assignee_id_fkey"
      columns: ["assignee_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "suggestions_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "suggestions_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "suggestion_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "suggestions_franchise_id_fkey"
      columns: ["franchise_id"]
isOneToOne: false
      referencedRelation: "franchises"
      referencedColumns: ["id"]
    }
                  ]
                },"template_versions": {
                  Row: {
                    "brand_kit_version_id": string | null,"composition": NonNullable<Json>,"created_at": string,"created_by": string | null,"editable": NonNullable<Json>,"id": string,"template_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_kit_version_id"?: string | null,"composition": NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"editable": NonNullable<Json>,"id"?: string,"template_id": string,"version": number
                  }
                  Update: {
                    "brand_kit_version_id"?: string | null,"composition"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"editable"?: NonNullable<Json>,"id"?: string,"template_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "template_versions_brand_kit_version_id_fkey"
      columns: ["brand_kit_version_id"]
isOneToOne: false
      referencedRelation: "brand_kit_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "template_versions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "template_versions_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "templates"
      referencedColumns: ["id"]
    }
                  ]
                },"templates": {
                  Row: {
                    "campaign_id": string | null,"created_at": string,"created_by": string | null,"current_version_id": string | null,"description": string | null,"draft_composition": NonNullable<Json>,"draft_editable": NonNullable<Json>,"id": string,"status": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"current_version_id"?: string | null,"description"?: string | null,"draft_composition": NonNullable<Json>,"draft_editable"?: NonNullable<Json>,"id"?: string,"status"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "campaign_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"current_version_id"?: string | null,"description"?: string | null,"draft_composition"?: NonNullable<Json>,"draft_editable"?: NonNullable<Json>,"id"?: string,"status"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "templates_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "templates_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "templates_current_version_fk"
      columns: ["current_version_id"]
isOneToOne: false
      referencedRelation: "template_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"territories": {
                  Row: {
                    "center_lat": number | null,"center_lng": number | null,"city": string,"created_at": string,"id": string,"name": string,"notes": string | null,"radius_m": number | null,"state": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "center_lat"?: number | null,"center_lng"?: number | null,"city": string,"created_at"?: string,"id"?: string,"name": string,"notes"?: string | null,"radius_m"?: number | null,"state": string,"updated_at"?: string
                  }
                  Update: {
                    "center_lat"?: number | null,"center_lng"?: number | null,"city"?: string,"created_at"?: string,"id"?: string,"name"?: string,"notes"?: string | null,"radius_m"?: number | null,"state"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ticket_attachments": {
                  Row: {
                    "created_at": string,"file_name": string,"id": string,"internal": boolean,"message_id": string | null,"mime": string,"size_bytes": number,"storage_path": string,"ticket_id": string,"uploaded_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"file_name": string,"id"?: string,"internal"?: boolean,"message_id"?: string | null,"mime": string,"size_bytes": number,"storage_path": string,"ticket_id": string,"uploaded_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"file_name"?: string,"id"?: string,"internal"?: boolean,"message_id"?: string | null,"mime"?: string,"size_bytes"?: number,"storage_path"?: string,"ticket_id"?: string,"uploaded_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ticket_attachments_message_id_fkey"
      columns: ["message_id"]
isOneToOne: false
      referencedRelation: "ticket_messages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ticket_attachments_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: false
      referencedRelation: "tickets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ticket_attachments_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ticket_categories": {
                  Row: {
                    "active": boolean,"department_id": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"department_id": string,"id"?: string,"name": string
                  }
                  Update: {
                    "active"?: boolean,"department_id"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ticket_categories_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    }
                  ]
                },"ticket_events": {
                  Row: {
                    "actor_id": string | null,"created_at": string,"data": NonNullable<Json>,"event": string,"id": number,"internal": boolean,"ticket_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"event": string,"id"?: never,"internal"?: boolean,"ticket_id": string
                  }
                  Update: {
                    "actor_id"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"event"?: string,"id"?: never,"internal"?: boolean,"ticket_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ticket_events_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ticket_events_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: false
      referencedRelation: "tickets"
      referencedColumns: ["id"]
    }
                  ]
                },"ticket_messages": {
                  Row: {
                    "author_id": string | null,"body": string,"created_at": string,"id": string,"internal": boolean,"ticket_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body": string,"created_at"?: string,"id"?: string,"internal"?: boolean,"ticket_id": string
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: string,"created_at"?: string,"id"?: string,"internal"?: boolean,"ticket_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ticket_messages_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ticket_messages_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: false
      referencedRelation: "tickets"
      referencedColumns: ["id"]
    }
                  ]
                },"tickets": {
                  Row: {
                    "assignee_id": string | null,"category_id": string,"closed_at": string | null,"created_at": string,"department_id": string,"first_responded_at": string | null,"first_response_due_at": string,"franchise_id": string,"id": string,"number": number,"priority": string,"requester_id": string,"resolution_due_at": string,"resolved_at": string | null,"status": string,"subject": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assignee_id"?: string | null,"category_id": string,"closed_at"?: string | null,"created_at"?: string,"department_id": string,"first_responded_at"?: string | null,"first_response_due_at": string,"franchise_id": string,"id"?: string,"number"?: never,"priority"?: string,"requester_id": string,"resolution_due_at": string,"resolved_at"?: string | null,"status"?: string,"subject": string,"updated_at"?: string
                  }
                  Update: {
                    "assignee_id"?: string | null,"category_id"?: string,"closed_at"?: string | null,"created_at"?: string,"department_id"?: string,"first_responded_at"?: string | null,"first_response_due_at"?: string,"franchise_id"?: string,"id"?: string,"number"?: never,"priority"?: string,"requester_id"?: string,"resolution_due_at"?: string,"resolved_at"?: string | null,"status"?: string,"subject"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tickets_assignee_id_fkey"
      columns: ["assignee_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tickets_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "ticket_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tickets_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tickets_franchise_id_fkey"
      columns: ["franchise_id"]
isOneToOne: false
      referencedRelation: "franchises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tickets_priority_fkey"
      columns: ["priority"]
isOneToOne: false
      referencedRelation: "sla_policies"
      referencedColumns: ["priority"]
    },{
      foreignKeyName: "tickets_requester_id_fkey"
      columns: ["requester_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"visit_list_items": {
                  Row: {
                    "added_by": string | null,"created_at": string,"id": string,"list_id": string,"place_id": string,"position": number,"status": string,"visited_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "added_by"?: string | null,"created_at"?: string,"id"?: string,"list_id": string,"place_id": string,"position"?: number,"status"?: string,"visited_at"?: string | null
                  }
                  Update: {
                    "added_by"?: string | null,"created_at"?: string,"id"?: string,"list_id"?: string,"place_id"?: string,"position"?: number,"status"?: string,"visited_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "visit_list_items_added_by_fkey"
      columns: ["added_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visit_list_items_list_id_fkey"
      columns: ["list_id"]
isOneToOne: false
      referencedRelation: "visit_lists"
      referencedColumns: ["id"]
    }
                  ]
                },"visit_lists": {
                  Row: {
                    "archived": boolean,"created_at": string,"created_by": string | null,"franchise_id": string,"id": string,"name": string,"planned_for": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived"?: boolean,"created_at"?: string,"created_by"?: string | null,"franchise_id": string,"id"?: string,"name": string,"planned_for"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "archived"?: boolean,"created_at"?: string,"created_by"?: string | null,"franchise_id"?: string,"id"?: string,"name"?: string,"planned_for"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "visit_lists_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visit_lists_franchise_id_fkey"
      columns: ["franchise_id"]
isOneToOne: false
      referencedRelation: "franchises"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invitations":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"add_document_version":
{ Args: { "p_document": string,"p_file_name": string,"p_mime": string,"p_notes"?: string,"p_path": string,"p_requires_read"?: boolean,"p_size": number,"p_valid_from"?: string }; Returns: string
                           },
"add_franchise_contract":
{ Args: { "p_file_name": string,"p_franchise": string,"p_mime": string,"p_path": string,"p_size": number }; Returns: number
                           },
"add_material_request_file":
{ Args: { "p_file_name": string,"p_mime": string,"p_path": string,"p_request": string,"p_role": string,"p_size": number }; Returns: string
                           },
"add_suggestion_attachment":
{ Args: { "p_file_name": string,"p_internal"?: boolean,"p_mime": string,"p_path": string,"p_size": number,"p_suggestion": string }; Returns: string
                           },
"add_ticket_attachment":
{ Args: { "p_file_name": string,"p_internal"?: boolean,"p_mime": string,"p_path": string,"p_size": number,"p_ticket": string }; Returns: string
                           },
"admin_notification_history":
{ Args: { "p_days"?: number }; Returns: {
              "category": string,"delivered": number,"event_key": string,"first_at": string,"read": number,"skipped": number,"title": string
            }[]
                           },
"admin_suggestion_internal":
{ Args: { "p_suggestion": string }; Returns: {
              "assignee_id": string,"priority": string
            }[]
                           },
"admin_suggestions":
{ Args: Record<PropertyKey, never>; Returns: {
              "assignee_id": string,"assignee_name": string,"author_id": string,"author_name": string,"category_id": string,"created_at": string,"franchise_id": string,"franchise_name": string,"id": string,"number": number,"priority": string,"status": string,"status_changed_at": string,"title": string,"updated_at": string
            }[]
                           },
"admin_usage_report":
{ Args: { "p_from": string,"p_to": string }; Returns: Json
                           },
"ai_feedback_summary":
{ Args: Record<PropertyKey, never>; Returns: {
              "negative": number,"positive": number,"total_answers": number
            }[]
                           },
"ai_finalize":
{ Args: { "p_cost": number,"p_error"?: string,"p_event": string,"p_in": number,"p_latency": number,"p_model": string,"p_out": number,"p_status": string }; Returns: undefined
                           },
"ai_knowledge_status":
{ Args: Record<PropertyKey, never>; Returns: {
              "chunks": number,"detail": string,"indexed_at": string,"last_error": string,"last_status": string,"source_id": string,"source_type": string,"title": string,"version_id": string
            }[]
                           },
"ai_reserve":
{ Args: { "p_correlation"?: string,"p_estimated": number,"p_user": string }; Returns: string
                           },
"ai_set_feedback":
{ Args: { "p_message": string,"p_value": number }; Returns: undefined
                           },
"ai_status":
{ Args: Record<PropertyKey, never>; Returns: {
              "daily_limit": number,"enabled": boolean,"used_today": number
            }[]
                           },
"ai_usage_summary":
{ Args: { "p_days"?: number }; Returns: {
              "cost_usd": number,"day": string,"failed": number,"input_tokens": number,"no_source": number,"output_tokens": number,"questions": number
            }[]
                           },
"archive_campaign":
{ Args: { "p_campaign": string }; Returns: undefined
                           },
"archive_feed_post":
{ Args: { "p_post": string }; Returns: undefined
                           },
"archive_gallery_item":
{ Args: { "p_item": string }; Returns: undefined
                           },
"archive_template":
{ Args: { "p_id": string }; Returns: undefined
                           },
"assessment_answer_key":
{ Args: { "p_assessment": string }; Returns: {
              "correct_index": number,"q_position": number
            }[]
                           },
"assign_onboarding":
{ Args: { "p_franchise": string,"p_owner"?: string,"p_start"?: string,"p_version": string }; Returns: string
                           },
"assign_suggestion":
{ Args: { "p_assignee": string,"p_suggestion": string }; Returns: undefined
                           },
"assign_ticket":
{ Args: { "p_assignee": string,"p_ticket": string }; Returns: undefined
                           },
"brand_kit_ai_references":
{ Args: { "p_category_slugs"?: (string)[] }; Returns: {
              "category_slug": string,"height": number,"id": string,"metadata": Json,"mime_type": string,"storage_path": string,"tags": (string)[],"title": string,"width": number
            }[]
                           },
"can_index_source":
{ Args: { "p_source": string,"p_type": string }; Returns: boolean
                           },
"can_manage_role":
{ Args: { "p_franchise": string,"p_role_key": string }; Returns: boolean
                           },
"change_material_request_status":
{ Args: { "p_note"?: string,"p_request": string,"p_status": string }; Returns: undefined
                           },
"change_suggestion_status":
{ Args: { "p_reason": string,"p_status": string,"p_suggestion": string }; Returns: undefined
                           },
"change_ticket_status":
{ Args: { "p_status": string,"p_ticket": string }; Returns: undefined
                           },
"complete_onboarding_step":
{ Args: { "p_assignment": string,"p_note"?: string,"p_step": string }; Returns: undefined
                           },
"confirm_document_read":
{ Args: { "p_version": string }; Returns: undefined
                           },
"confirm_feed_read":
{ Args: { "p_version": string }; Returns: undefined
                           },
"course_progress_report":
{ Args: { "p_course": string }; Returns: {
              "attempts": number,"best_score": number,"certificate_code": string,"certified_at": string,"franchise_name": string,"full_name": string,"lessons_done": number,"lessons_total": number,"user_id": string
            }[]
                           },
"create_franchise":
{ Args: { "p_data": Json,"p_territories"?: Json }; Returns: string
                           },
"create_invitation":
{ Args: { "p_email": string,"p_franchise": string,"p_role_key": string,"p_user": string }; Returns: string
                           },
"create_material_request":
{ Args: { "p_deadline": string,"p_description": string,"p_format_notes": string,"p_franchise": string,"p_kind": string,"p_title": string }; Returns: string
                           },
"create_ticket":
{ Args: { "p_body": string,"p_category": string,"p_franchise": string,"p_priority"?: string,"p_subject": string }; Returns: string
                           },
"delete_brand_kit_asset":
{ Args: { "p_asset": string }; Returns: undefined
                           },
"document_read_stats":
{ Args: { "p_document": string }; Returns: {
              "audience": number,"reads": number,"version": number,"version_id": string
            }[]
                           },
"editorial_cancel_job":
{ Args: { "p_job": string }; Returns: string
                           },
"editorial_claim":
{ Args: { "p_lease_seconds"?: number }; Returns: {
              "attempts": number,
"campaign_id": string | null,
"cancel_requested": boolean,
"config_snapshot": NonNullable<Json>,
"cost_usd": number,
"created_at": string,
"error": string | null,
"feed_post_id": string | null,
"finished_at": string | null,
"id": string,
"kind": string,
"lease_until": string | null,
"max_attempts": number,
"model": string | null,
"next_attempt_at": string,
"output": Json | null,
"phase": string,
"prompt_version": string | null,
"requested_by": string | null,
"started_at": string | null,
"status": string,
"trigger": string,
"window_key": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "generation_jobs"
        isOneToOne: false
        isSetofReturn: true
      } },
"editorial_complete_pieces":
{ Args: { "p_assets": Json,"p_done"?: boolean,"p_job": string }; Returns: undefined
                           },
"editorial_complete_text":
{ Args: { "p_attempt": string,"p_cost": number,"p_in": number,"p_job": string,"p_latency": number,"p_model": string,"p_out": number,"p_payload": Json,"p_prompt_version": string,"p_provider_id": string }; Returns: string
                           },
"editorial_fail":
{ Args: { "p_attempt": string,"p_cost"?: number,"p_error": string,"p_in"?: number,"p_job": string,"p_latency"?: number,"p_out"?: number,"p_transient": boolean }; Returns: string
                           },
"editorial_month_spend":
{ Args: { "p_kind": string }; Returns: number
                           },
"editorial_request_job":
{ Args: { "p_kind": string }; Returns: string
                           },
"editorial_reserve":
{ Args: { "p_estimated": number,"p_job": string,"p_model": string }; Returns: string
                           },
"editorial_retry_job":
{ Args: { "p_job": string }; Returns: undefined
                           },
"feed_read_stats":
{ Args: { "p_post": string }; Returns: {
              "audience": number,"reads": number,"version_id": string
            }[]
                           },
"find_user_id_by_email":
{ Args: { "p_email": string }; Returns: string
                           },
"global_search":
{ Args: { "p_area"?: string,"p_q": string }; Returns: {
              "id": string,"kind": string,"link": string,"snippet": string,"title": string
            }[]
                           },
"import_brand_kit_asset":
{ Args: { "p": Json }; Returns: Json
                           },
"list_members":
{ Args: { "p_franchise"?: string }; Returns: {
              "activated_at": string,"can_manage": boolean,"created_at": string,"email": string,"franchise_id": string,"franchise_name": string,"full_name": string,"invitation_expires_at": string,"invitation_status": string,"membership_id": string,"role_key": string,"role_name": string,"role_scope": string,"status": string,"user_id": string
            }[]
                           },
"list_suggestion_staff":
{ Args: Record<PropertyKey, never>; Returns: {
              "full_name": string,"user_id": string
            }[]
                           },
"list_ticket_staff":
{ Args: Record<PropertyKey, never>; Returns: {
              "full_name": string,"user_id": string
            }[]
                           },
"map_can_view_place":
{ Args: { "p_franchise": string,"p_place": string }; Returns: boolean
                           },
"map_check_scope":
{ Args: { "p_franchise": string,"p_territory": string }; Returns: {
              "center_lat": number,"center_lng": number,"city": string,"radius_m": number,"state": string
            }[]
                           },
"map_finalize":
{ Args: { "p_error": string,"p_event": string,"p_latency": number,"p_results": number,"p_status": string }; Returns: undefined
                           },
"map_month_spend":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"map_my_territories":
{ Args: Record<PropertyKey, never>; Returns: {
              "center_lat": number,"center_lng": number,"city": string,"exclusive": boolean,"franchise_id": string,"franchise_name": string,"name": string,"radius_m": number,"state": string,"territory_id": string
            }[]
                           },
"map_record_sightings":
{ Args: { "p_franchise": string,"p_places": (string)[],"p_territory": string }; Returns: (string)[]
                           },
"map_reserve":
{ Args: { "p_correlation": string,"p_franchise": string,"p_kind": string,"p_territory": string,"p_user": string }; Returns: string
                           },
"map_status":
{ Args: Record<PropertyKey, never>; Returns: {
              "daily_limit": number,"enabled": boolean,"used_today": number
            }[]
                           },
"map_usage_summary":
{ Args: { "p_days"?: number }; Returns: {
              "cost_usd": number,"day": string,"details": number,"failed": number,"searches": number
            }[]
                           },
"mark_all_notifications_read":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"match_knowledge":
{ Args: { "p_embedding": string,"p_k"?: number,"p_min"?: number,"p_scope_id"?: string,"p_scope_type"?: string }; Returns: {
              "chunk_id": string,"content": string,"document_version_id": string,"page": number,"similarity": number,"source_id": string,"source_type": string,"title": string,"version": number
            }[]
                           },
"match_knowledge_eval":
{ Args: { "p_embedding": string,"p_k"?: number,"p_min"?: number }; Returns: {
              "chunk_id": string,"content": string,"document_version_id": string,"page": number,"similarity": number,"source_id": string,"source_type": string,"title": string,"version": number
            }[]
                           },
"my_context":
{ Args: Record<PropertyKey, never>; Returns: {
              "franchise_id": string,"franchise_name": string,"membership_id": string,"permissions": (string)[],"region_id": string,"role_key": string,"role_name": string,"role_scope": string,"status": string
            }[]
                           },
"notification_category":
{ Args: { "p_event_key": string }; Returns: string
                           },
"onboarding_assignments_summary":
{ Args: Record<PropertyKey, never>; Returns: {
              "assignment_id": string,"awaiting_validation": number,"franchise_id": string,"franchise_name": string,"overdue": number,"required_done": number,"required_total": number,"start_date": string,"status": string,"template_name": string,"version": number
            }[]
                           },
"onboarding_overview":
{ Args: { "p_assignment": string }; Returns: {
              "completed_at": string,"description": string,"due_date": string,"evidence_name": string,"link_id": string,"link_type": string,"needs_evidence": boolean,"note": string,"phase": string,"required": boolean,"review_note": string,"status": string,"step_id": string,"step_position": number,"title": string
            }[]
                           },
"platform_status":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"post_material_message":
{ Args: { "p_body": string,"p_internal"?: boolean,"p_request": string }; Returns: string
                           },
"publish_brand_kit":
{ Args: { "p_id": string }; Returns: number
                           },
"publish_campaign":
{ Args: { "p_campaign": string }; Returns: undefined
                           },
"publish_document":
{ Args: { "p_document": string,"p_version": string }; Returns: undefined
                           },
"publish_feed_post":
{ Args: { "p_post": string,"p_publish_at"?: string }; Returns: undefined
                           },
"publish_gallery_item":
{ Args: { "p_item": string }; Returns: undefined
                           },
"publish_onboarding_version":
{ Args: { "p_steps": Json,"p_template": string }; Returns: string
                           },
"publish_template":
{ Args: { "p_id": string }; Returns: number
                           },
"rate_ticket":
{ Args: { "p_comment"?: string,"p_rating": number,"p_ticket": string }; Returns: undefined
                           },
"replace_brand_kit_asset":
{ Args: { "p_asset": string,"p_height": number,"p_mime": string,"p_note": string,"p_sha256": string,"p_size": number,"p_storage_path": string,"p_thumbnail_path": string,"p_width": number }; Returns: number
                           },
"reply_suggestion":
{ Args: { "p_body": string,"p_internal"?: boolean,"p_suggestion": string }; Returns: string
                           },
"reply_ticket":
{ Args: { "p_body": string,"p_internal"?: boolean,"p_ticket": string }; Returns: string
                           },
"resubmit_campaign":
{ Args: { "p_campaign": string }; Returns: undefined
                           },
"review_campaign":
{ Args: { "p_campaign": string,"p_decision": string,"p_note"?: string }; Returns: undefined
                           },
"review_feed_post":
{ Args: { "p_decision": string,"p_note"?: string,"p_post": string }; Returns: undefined
                           },
"review_onboarding_evidence":
{ Args: { "p_approve": boolean,"p_assignment": string,"p_note"?: string,"p_step": string }; Returns: undefined
                           },
"save_assessment":
{ Args: { "p_course": string,"p_max_attempts": number,"p_min_score": number,"p_questions": Json,"p_title": string }; Returns: string
                           },
"save_feed_draft":
{ Args: { "p_body": string,"p_cta_label": string,"p_cta_route": string,"p_must_read": boolean,"p_pinned"?: boolean,"p_post": string,"p_title": string,"p_type": string }; Returns: string
                           },
"save_lesson_progress":
{ Args: { "p_completed"?: boolean,"p_lesson": string,"p_seconds": number }; Returns: undefined
                           },
"search_norm":
{ Args: { "t": string }; Returns: string
                           },
"set_brand_kit_ai_reference":
{ Args: { "p_enabled": boolean,"p_ids": (string)[] }; Returns: number
                           },
"set_brand_kit_status":
{ Args: { "p_ids": (string)[],"p_status": string,"p_visibility"?: string }; Returns: number
                           },
"set_course_status":
{ Args: { "p_course": string,"p_status": string }; Returns: undefined
                           },
"set_document_status":
{ Args: { "p_document": string,"p_status": string }; Returns: undefined
                           },
"set_feed_pinned":
{ Args: { "p_pinned": boolean,"p_post": string }; Returns: undefined
                           },
"set_membership_status":
{ Args: { "p_membership": string,"p_status": string }; Returns: undefined
                           },
"set_onboarding_status":
{ Args: { "p_assignment": string,"p_status": string }; Returns: undefined
                           },
"set_suggestion_priority":
{ Args: { "p_priority": string,"p_suggestion": string }; Returns: undefined
                           },
"studio_can_create":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"studio_can_edit_brand":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"studio_cancel_submission":
{ Args: { "p_project": string }; Returns: undefined
                           },
"studio_convert_to_free":
{ Args: { "p_project": string }; Returns: undefined
                           },
"studio_create_from_template":
{ Args: { "p_franchise": string,"p_template": string }; Returns: string
                           },
"studio_create_project":
{ Args: { "p_composition": Json,"p_franchise": string,"p_title": string }; Returns: string
                           },
"studio_duplicate":
{ Args: { "p_project": string }; Returns: string
                           },
"studio_export_check":
{ Args: { "p_project": string }; Returns: {
              "composition": Json,"content_hash": string,"franchise_id": string,"kind": string,"version_id": string
            }[]
                           },
"studio_finalize":
{ Args: { "p_cost": number,"p_error": string,"p_generation": string,"p_latency": number,"p_output": string,"p_provider_id": string,"p_status": string }; Returns: undefined
                           },
"studio_finalize_layers":
{ Args: { "p_cost": number,"p_error": string,"p_generation": string,"p_latency": number,"p_layers": Json,"p_provider_id": string,"p_status": string }; Returns: undefined
                           },
"studio_month_spend":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"studio_register_upload":
{ Args: { "p_height": number,"p_mime": string,"p_path": string,"p_size": number,"p_width": number }; Returns: string
                           },
"studio_reserve":
{ Args: { "p_correlation": string,"p_images"?: number,"p_input": string,"p_mode": string,"p_project": string,"p_prompt": string,"p_user": string }; Returns: string
                           },
"studio_review":
{ Args: { "p_decision": string,"p_note"?: string,"p_project": string,"p_version": string }; Returns: undefined
                           },
"studio_revoke":
{ Args: { "p_note": string,"p_project": string }; Returns: undefined
                           },
"studio_set_preview":
{ Args: { "p_path": string,"p_version": string }; Returns: undefined
                           },
"studio_status":
{ Args: Record<PropertyKey, never>; Returns: {
              "ai_enabled": boolean,"background_removal": boolean,"daily_limit": number,"used_today": number
            }[]
                           },
"studio_submit":
{ Args: { "p_project": string }; Returns: string
                           },
"studio_usage_summary":
{ Args: { "p_days"?: number }; Returns: {
              "cost_usd": number,"day": string,"failed": number,"generations": number
            }[]
                           },
"submit_assessment":
{ Args: { "p_answers": (number)[],"p_assessment": string }; Returns: {
              "attempts_used": number,"certificate_code": string,"max_attempts": number,"passed": boolean,"score": number
            }[]
                           },
"submit_feed_post":
{ Args: { "p_post": string }; Returns: undefined
                           },
"submit_onboarding_evidence":
{ Args: { "p_assignment": string,"p_file_name": string,"p_note"?: string,"p_path": string,"p_step": string }; Returns: undefined
                           },
"submit_suggestion":
{ Args: { "p_category": string,"p_description": string,"p_franchise": string,"p_title": string }; Returns: string
                           },
"verify_certificate":
{ Args: { "p_code": string }; Returns: {
              "course": string,"holder": string,"issued_at": string,"score": number
            }[]
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
