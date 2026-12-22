
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string,"id": number,"metadata": NonNullable<Json>,"target_id": string | null,"target_table": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string,"id"?: never,"metadata"?: NonNullable<Json>,"target_id"?: string | null,"target_table"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string,"id"?: never,"metadata"?: NonNullable<Json>,"target_id"?: string | null,"target_table"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"platform_settings": {
                  Row: {
                    "default_commission_bps": number,"default_first_payout_delay_days": number,"default_new_kitchen_daily_order_limit": number | null,"default_new_kitchen_days": number,"default_payout_frequency": Database["public"]['Enums']["payout_frequency"],"default_payout_weekday": number,"default_reserve_bps": number,"id": boolean,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "default_commission_bps"?: number,"default_first_payout_delay_days"?: number,"default_new_kitchen_daily_order_limit"?: number | null,"default_new_kitchen_days"?: number,"default_payout_frequency"?: Database["public"]['Enums']["payout_frequency"],"default_payout_weekday"?: number,"default_reserve_bps"?: number,"id"?: boolean,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "default_commission_bps"?: number,"default_first_payout_delay_days"?: number,"default_new_kitchen_daily_order_limit"?: number | null,"default_new_kitchen_days"?: number,"default_payout_frequency"?: Database["public"]['Enums']["payout_frequency"],"default_payout_weekday"?: number,"default_reserve_bps"?: number,"id"?: boolean,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"id": string,"role": Database["public"]['Enums']["app_role"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id": string,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"rate_limits": {
                  Row: {
                    "hits": number,"key": string,"window_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "hits"?: number,"key": string,"window_start": string
                  }
                  Update: {
                    "hits"?: number,"key"?: string,"window_start"?: string
                  }
                  Relationships: [
                    
                  ]
                },"stripe_events": {
                  Row: {
                    "account": string | null,"id": string,"livemode": boolean,"processed_at": string | null,"received_at": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account"?: string | null,"id": string,"livemode": boolean,"processed_at"?: string | null,"received_at"?: string,"type": string
                  }
                  Update: {
                    "account"?: string | null,"id"?: string,"livemode"?: boolean,"processed_at"?: string | null,"received_at"?: string,"type"?: string
                  }
                  Relationships: [
                    
                  ]
                },"vendor_documents": {
                  Row: {
                    "created_at": string,"expires_on": string | null,"file_name": string,"id": string,"kind": Database["public"]['Enums']["document_kind"],"review_note": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"status": Database["public"]['Enums']["document_status"],"storage_path": string,"vendor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expires_on"?: string | null,"file_name": string,"id"?: string,"kind": Database["public"]['Enums']["document_kind"],"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["document_status"],"storage_path": string,"vendor_id": string
                  }
                  Update: {
                    "created_at"?: string,"expires_on"?: string | null,"file_name"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["document_kind"],"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["document_status"],"storage_path"?: string,"vendor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vendor_documents_vendor_id_fkey"
      columns: ["vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["id"]
    }
                  ]
                },"vendors": {
                  Row: {
                    "about": string | null,"agreement_accepted_at": string | null,"agreement_version": string | null,"base_city": string,"business_name": string,"commission_bps": number | null,"created_at": string,"deleted_at": string | null,"first_approved_at": string | null,"first_payout_delay_days": number | null,"id": string,"new_kitchen_daily_order_limit": number | null,"new_kitchen_days": number | null,"owner_id": string,"payout_frequency": Database["public"]['Enums']["payout_frequency"] | null,"payout_weekday": number | null,"payouts_enabled": boolean,"permit_checked_at": string | null,"permit_checked_by": string | null,"permit_expires_on": string | null,"phone": string,"reserve_bps": number | null,"review_note": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"status": Database["public"]['Enums']["vendor_status"],"stripe_account_id": string | null,"stripe_details_due": boolean,"stripe_payout_failed_at": string | null,"submitted_at": string | null,"terms_note": string | null,"updated_at": string,"vendor_is_live": boolean | null
                  }
                  ComputedFields: "vendor_is_live"
                  Insert: {
                    "about"?: string | null,"agreement_accepted_at"?: string | null,"agreement_version"?: string | null,"base_city": string,"business_name": string,"commission_bps"?: number | null,"created_at"?: string,"deleted_at"?: string | null,"first_approved_at"?: string | null,"first_payout_delay_days"?: number | null,"id"?: string,"new_kitchen_daily_order_limit"?: number | null,"new_kitchen_days"?: number | null,"owner_id": string,"payout_frequency"?: Database["public"]['Enums']["payout_frequency"] | null,"payout_weekday"?: number | null,"payouts_enabled"?: boolean,"permit_checked_at"?: string | null,"permit_checked_by"?: string | null,"permit_expires_on"?: string | null,"phone": string,"reserve_bps"?: number | null,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["vendor_status"],"stripe_account_id"?: string | null,"stripe_details_due"?: boolean,"stripe_payout_failed_at"?: string | null,"submitted_at"?: string | null,"terms_note"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "about"?: string | null,"agreement_accepted_at"?: string | null,"agreement_version"?: string | null,"base_city"?: string,"business_name"?: string,"commission_bps"?: number | null,"created_at"?: string,"deleted_at"?: string | null,"first_approved_at"?: string | null,"first_payout_delay_days"?: number | null,"id"?: string,"new_kitchen_daily_order_limit"?: number | null,"new_kitchen_days"?: number | null,"owner_id"?: string,"payout_frequency"?: Database["public"]['Enums']["payout_frequency"] | null,"payout_weekday"?: number | null,"payouts_enabled"?: boolean,"permit_checked_at"?: string | null,"permit_checked_by"?: string | null,"permit_expires_on"?: string | null,"phone"?: string,"reserve_bps"?: number | null,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["vendor_status"],"stripe_account_id"?: string | null,"stripe_details_due"?: boolean,"stripe_payout_failed_at"?: string | null,"submitted_at"?: string | null,"terms_note"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"waitlist_students": {
                  Row: {
                    "budget_range": string | null,"campus": string | null,"city": string | null,"consent_at": string | null,"consent_email": boolean,"consent_text": string | null,"consent_version": string | null,"created_at": string,"cuisines": (string)[],"deleted_at": string | null,"diets": (string)[],"email": string,"first_name": string | null,"id": string,"phone": string | null,"postal_prefix": string | null,"preferred_start": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "budget_range"?: string | null,"campus"?: string | null,"city"?: string | null,"consent_at"?: string | null,"consent_email"?: boolean,"consent_text"?: string | null,"consent_version"?: string | null,"created_at"?: string,"cuisines"?: (string)[],"deleted_at"?: string | null,"diets"?: (string)[],"email": string,"first_name"?: string | null,"id"?: string,"phone"?: string | null,"postal_prefix"?: string | null,"preferred_start"?: string | null
                  }
                  Update: {
                    "budget_range"?: string | null,"campus"?: string | null,"city"?: string | null,"consent_at"?: string | null,"consent_email"?: boolean,"consent_text"?: string | null,"consent_version"?: string | null,"created_at"?: string,"cuisines"?: (string)[],"deleted_at"?: string | null,"diets"?: (string)[],"email"?: string,"first_name"?: string | null,"id"?: string,"phone"?: string | null,"postal_prefix"?: string | null,"preferred_start"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"waitlist_vendors": {
                  Row: {
                    "already_delivers": boolean | null,"business_name": string | null,"city": string | null,"consent_at": string | null,"consent_email": boolean,"consent_text": string | null,"consent_version": string | null,"contact_name": string,"created_at": string,"cuisines": (string)[],"daily_capacity": number | null,"deleted_at": string | null,"delivery_areas": (string)[],"email": string,"id": string,"permit_authority": string | null,"permit_status": string,"phone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "already_delivers"?: boolean | null,"business_name"?: string | null,"city"?: string | null,"consent_at"?: string | null,"consent_email"?: boolean,"consent_text"?: string | null,"consent_version"?: string | null,"contact_name": string,"created_at"?: string,"cuisines"?: (string)[],"daily_capacity"?: number | null,"deleted_at"?: string | null,"delivery_areas"?: (string)[],"email": string,"id"?: string,"permit_authority"?: string | null,"permit_status": string,"phone": string
                  }
                  Update: {
                    "already_delivers"?: boolean | null,"business_name"?: string | null,"city"?: string | null,"consent_at"?: string | null,"consent_email"?: boolean,"consent_text"?: string | null,"consent_version"?: string | null,"contact_name"?: string,"created_at"?: string,"cuisines"?: (string)[],"daily_capacity"?: number | null,"deleted_at"?: string | null,"delivery_areas"?: (string)[],"email"?: string,"id"?: string,"permit_authority"?: string | null,"permit_status"?: string,"phone"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "student_demand_by_campus": {
                  Row: {
                    "campus": string | null,"students": number
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"student_demand_by_city": {
                  Row: {
                    "city": string | null,"students": number
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"student_demand_by_diet": {
                  Row: {
                    "diet": string,"students": number
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "accept_vendor_agreement":
{ Args: { "p_version": string }; Returns: undefined
                           },
"create_my_kitchen":
{ Args: { "p_base_city": string,"p_business_name": string,"p_phone": string }; Returns: string
                           },
"hit_rate_limit":
{ Args: { "p_key": string,"p_max": number,"p_window_seconds": number }; Returns: boolean
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_service_city":
{ Args: { "p_city": string }; Returns: boolean
                           },
"owns_vendor":
{ Args: { "p_vendor": string }; Returns: boolean
                           },
"review_kitchen":
{ Args: { "p_decision": Database["public"]['Enums']["vendor_status"],"p_note": string,"p_vendor": string }; Returns: undefined
                           },
"submit_my_kitchen":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"vendor_is_live":
{ Args: { "v": Omit<Database["public"]['Tables']["vendors"]['Row'], Database["public"]['Tables']["vendors"]['ComputedFields']> }; Returns: boolean
                           },
"vendor_terms":
{ Args: { "p_vendor": string }; Returns: {
              "commission_bps": number,"commission_is_default": boolean,"first_payout_delay_days": number,"new_kitchen_daily_order_limit": number,"new_kitchen_days": number,"new_kitchen_until": string,"payout_frequency": Database["public"]['Enums']["payout_frequency"],"payout_weekday": number,"protections_are_default": boolean,"reserve_bps": number
            }[]
                           }
          }
          Enums: {
            "app_role": "customer"|"vendor"|"admin","document_kind": "health_permit"|"foodsafe"|"other","document_status": "pending"|"accepted"|"rejected","payout_frequency": "weekly"|"biweekly"|"monthly","vendor_status": "draft"|"submitted"|"approved"|"rejected"|"suspended"|"removed"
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
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "app_role": ["customer", "vendor", "admin"],"document_kind": ["health_permit", "foodsafe", "other"],"document_status": ["pending", "accepted", "rejected"],"payout_frequency": ["weekly", "biweekly", "monthly"],"vendor_status": ["draft", "submitted", "approved", "rejected", "suspended", "removed"]
          }
        }
} as const
