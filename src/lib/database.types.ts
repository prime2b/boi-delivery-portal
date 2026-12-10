
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "audit_logs": {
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
                    "audience_type": string,"captions": string | null,"created_at": string,"created_by": string | null,"description": string | null,"ends_at": string | null,"id": string,"instructions": string | null,"objective": string | null,"published_at": string | null,"starts_at": string,"status": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "audience_type": string,"captions"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"ends_at"?: string | null,"id"?: string,"instructions"?: string | null,"objective"?: string | null,"published_at"?: string | null,"starts_at"?: string,"status"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "audience_type"?: string,"captions"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"ends_at"?: string | null,"id"?: string,"instructions"?: string | null,"objective"?: string | null,"published_at"?: string | null,"starts_at"?: string,"status"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "campaigns_created_by_fkey"
      columns: ["created_by"]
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
                    "category_id": string | null,"created_at": string,"created_by": string | null,"current_version_id": string | null,"description": string | null,"id": string,"published_at": string | null,"status": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"current_version_id"?: string | null,"description"?: string | null,"id"?: string,"published_at"?: string | null,"status"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "category_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"current_version_id"?: string | null,"description"?: string | null,"id"?: string,"published_at"?: string | null,"status"?: string,"title"?: string,"updated_at"?: string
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
                    "approved_version_id": string | null,"created_at": string,"created_by": string | null,"current_version_id": string | null,"id": string,"origin": string,"pinned": boolean,"publish_at": string | null,"published_at": string | null,"published_version_id": string | null,"review_note": string | null,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_version_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"current_version_id"?: string | null,"id"?: string,"origin"?: string,"pinned"?: boolean,"publish_at"?: string | null,"published_at"?: string | null,"published_version_id"?: string | null,"review_note"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "approved_version_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"current_version_id"?: string | null,"id"?: string,"origin"?: string,"pinned"?: boolean,"publish_at"?: string | null,"published_at"?: string | null,"published_version_id"?: string | null,"review_note"?: string | null,"status"?: string,"updated_at"?: string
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
                    "activated_on": string | null,"city": string | null,"created_at": string,"id": string,"name": string,"region_id": string | null,"state": string | null,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activated_on"?: string | null,"city"?: string | null,"created_at"?: string,"id"?: string,"name": string,"region_id"?: string | null,"state"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "activated_on"?: string | null,"city"?: string | null,"created_at"?: string,"id"?: string,"name"?: string,"region_id"?: string | null,"state"?: string | null,"status"?: string,"updated_at"?: string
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
                },"territories": {
                  Row: {
                    "city": string,"created_at": string,"id": string,"name": string,"notes": string | null,"state": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "city": string,"created_at"?: string,"id"?: string,"name": string,"notes"?: string | null,"state": string,"updated_at"?: string
                  }
                  Update: {
                    "city"?: string,"created_at"?: string,"id"?: string,"name"?: string,"notes"?: string | null,"state"?: string,"updated_at"?: string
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
"add_ticket_attachment":
{ Args: { "p_file_name": string,"p_internal"?: boolean,"p_mime": string,"p_path": string,"p_size": number,"p_ticket": string }; Returns: string
                           },
"archive_campaign":
{ Args: { "p_campaign": string }; Returns: undefined
                           },
"archive_feed_post":
{ Args: { "p_post": string }; Returns: undefined
                           },
"assign_ticket":
{ Args: { "p_assignee": string,"p_ticket": string }; Returns: undefined
                           },
"can_manage_role":
{ Args: { "p_franchise": string,"p_role_key": string }; Returns: boolean
                           },
"change_ticket_status":
{ Args: { "p_status": string,"p_ticket": string }; Returns: undefined
                           },
"confirm_document_read":
{ Args: { "p_version": string }; Returns: undefined
                           },
"confirm_feed_read":
{ Args: { "p_version": string }; Returns: undefined
                           },
"create_invitation":
{ Args: { "p_email": string,"p_franchise": string,"p_role_key": string,"p_user": string }; Returns: string
                           },
"create_ticket":
{ Args: { "p_body": string,"p_category": string,"p_franchise": string,"p_priority"?: string,"p_subject": string }; Returns: string
                           },
"document_read_stats":
{ Args: { "p_document": string }; Returns: {
              "audience": number,"reads": number,"version": number,"version_id": string
            }[]
                           },
"feed_read_stats":
{ Args: { "p_post": string }; Returns: {
              "audience": number,"reads": number,"version_id": string
            }[]
                           },
"find_user_id_by_email":
{ Args: { "p_email": string }; Returns: string
                           },
"list_members":
{ Args: { "p_franchise"?: string }; Returns: {
              "activated_at": string,"can_manage": boolean,"created_at": string,"email": string,"franchise_id": string,"franchise_name": string,"full_name": string,"invitation_expires_at": string,"invitation_status": string,"membership_id": string,"role_key": string,"role_name": string,"role_scope": string,"status": string,"user_id": string
            }[]
                           },
"list_ticket_staff":
{ Args: Record<PropertyKey, never>; Returns: {
              "full_name": string,"user_id": string
            }[]
                           },
"mark_all_notifications_read":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"my_context":
{ Args: Record<PropertyKey, never>; Returns: {
              "franchise_id": string,"franchise_name": string,"membership_id": string,"permissions": (string)[],"region_id": string,"role_key": string,"role_name": string,"role_scope": string,"status": string
            }[]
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
"rate_ticket":
{ Args: { "p_comment"?: string,"p_rating": number,"p_ticket": string }; Returns: undefined
                           },
"reply_ticket":
{ Args: { "p_body": string,"p_internal"?: boolean,"p_ticket": string }; Returns: string
                           },
"review_feed_post":
{ Args: { "p_decision": string,"p_note"?: string,"p_post": string }; Returns: undefined
                           },
"save_feed_draft":
{ Args: { "p_body": string,"p_cta_label": string,"p_cta_route": string,"p_must_read": boolean,"p_pinned"?: boolean,"p_post": string,"p_title": string,"p_type": string }; Returns: string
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
"submit_feed_post":
{ Args: { "p_post": string }; Returns: undefined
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
