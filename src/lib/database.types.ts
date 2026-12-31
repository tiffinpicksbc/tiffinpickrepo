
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
                },"catering_quotes": {
                  Row: {
                    "cancel_hours": number,"created_at": string,"currency": string,"delivery_fee_cents": number,"food_cents": number,"id": string,"menu": string,"request_id": string,"status": string,"updated_at": string,"valid_until": string,"vendor_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "cancel_hours"?: number,"created_at"?: string,"currency"?: string,"delivery_fee_cents"?: number,"food_cents": number,"id"?: string,"menu": string,"request_id": string,"status"?: string,"updated_at"?: string,"valid_until": string,"vendor_id": string,"version"?: number
                  }
                  Update: {
                    "cancel_hours"?: number,"created_at"?: string,"currency"?: string,"delivery_fee_cents"?: number,"food_cents"?: number,"id"?: string,"menu"?: string,"request_id"?: string,"status"?: string,"updated_at"?: string,"valid_until"?: string,"vendor_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "catering_quotes_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "catering_requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "catering_quotes_vendor_id_fkey"
      columns: ["vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["id"]
    }
                  ]
                },"catering_requests": {
                  Row: {
                    "booked_order_id": string | null,"budget_cents": number | null,"city": string,"closed_at": string | null,"code": string,"created_at": string,"customer_id": string | null,"deliver_at": string,"details": string | null,"diets": (string)[],"event_on": string,"guests": number,"id": string,"status": string,"updated_at": string,"catering_bookable": boolean | null
                  }
                  ComputedFields: "catering_bookable"
                  Insert: {
                    "booked_order_id"?: string | null,"budget_cents"?: number | null,"city": string,"closed_at"?: string | null,"code"?: string,"created_at"?: string,"customer_id"?: string | null,"deliver_at": string,"details"?: string | null,"diets"?: (string)[],"event_on": string,"guests": number,"id"?: string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "booked_order_id"?: string | null,"budget_cents"?: number | null,"city"?: string,"closed_at"?: string | null,"code"?: string,"created_at"?: string,"customer_id"?: string | null,"deliver_at"?: string,"details"?: string | null,"diets"?: (string)[],"event_on"?: string,"guests"?: number,"id"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "catering_requests_booked_order_id_fkey"
      columns: ["booked_order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "catering_requests_city_fkey"
      columns: ["city"]
isOneToOne: false
      referencedRelation: "service_cities"
      referencedColumns: ["city"]
    }
                  ]
                },"community_searches": {
                  Row: {
                    "added": number,"id": number,"place": string,"results": number,"searched_at": string,"searched_by": string | null,"searches": number
                  }
                  ComputedFields: never
                  Insert: {
                    "added": number,"id"?: never,"place": string,"results": number,"searched_at"?: string,"searched_by"?: string | null,"searches": number
                  }
                  Update: {
                    "added"?: number,"id"?: never,"place"?: string,"results"?: number,"searched_at"?: string,"searched_by"?: string | null,"searches"?: number
                  }
                  Relationships: [
                    
                  ]
                },"customer_communities": {
                  Row: {
                    "campus": string | null,"city": string | null,"created_at": string,"found_by": string,"id": string,"kind": string,"link": string,"link_key": string | null,"name": string,"notes": string | null,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "campus"?: string | null,"city"?: string | null,"created_at"?: string,"found_by"?: string,"id"?: string,"kind": string,"link": string,"link_key"?: never,"name": string,"notes"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "campus"?: string | null,"city"?: string | null,"created_at"?: string,"found_by"?: string,"id"?: string,"kind"?: string,"link"?: string,"link_key"?: never,"name"?: string,"notes"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "customer_communities_city_fkey"
      columns: ["city"]
isOneToOne: false
      referencedRelation: "service_cities"
      referencedColumns: ["city"]
    }
                  ]
                },"customer_credits": {
                  Row: {
                    "amount_cents": number,"created_at": string,"currency": string,"customer_id": string,"expires_at": string,"id": string,"kind": string,"min_order_cents": number
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"created_at"?: string,"currency"?: string,"customer_id": string,"expires_at": string,"id"?: string,"kind": string,"min_order_cents": number
                  }
                  Update: {
                    "amount_cents"?: number,"created_at"?: string,"currency"?: string,"customer_id"?: string,"expires_at"?: string,"id"?: string,"kind"?: string,"min_order_cents"?: number
                  }
                  Relationships: [
                    
                  ]
                },"customer_sources": {
                  Row: {
                    "claim_accepted": boolean | null,"claim_answered_at": string | null,"claim_requested_at": string | null,"customer_id": string,"since": string,"source": Database["public"]['Enums']["customer_source"],"vendor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "claim_accepted"?: boolean | null,"claim_answered_at"?: string | null,"claim_requested_at"?: string | null,"customer_id": string,"since"?: string,"source": Database["public"]['Enums']["customer_source"],"vendor_id": string
                  }
                  Update: {
                    "claim_accepted"?: boolean | null,"claim_answered_at"?: string | null,"claim_requested_at"?: string | null,"customer_id"?: string,"since"?: string,"source"?: Database["public"]['Enums']["customer_source"],"vendor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "customer_sources_vendor_id_fkey"
      columns: ["vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["id"]
    }
                  ]
                },"deliveries": {
                  Row: {
                    "courier_name": string | null,"created_at": string,"deliver_on": string,"delivered_at": string | null,"delivered_photo_path": string | null,"dispatched_at": string | null,"eta_from": string | null,"eta_to": string | null,"failure_reason": string | null,"id": string,"kitchen_closed": boolean,"order_id": string,"status": Database["public"]['Enums']["delivery_status"],"updated_at": string,"vendor_id": string,"window_end": string,"window_start": string,"meal_changeable": boolean | null
                  }
                  ComputedFields: "meal_changeable"
                  Insert: {
                    "courier_name"?: string | null,"created_at"?: string,"deliver_on": string,"delivered_at"?: string | null,"delivered_photo_path"?: string | null,"dispatched_at"?: string | null,"eta_from"?: string | null,"eta_to"?: string | null,"failure_reason"?: string | null,"id"?: string,"kitchen_closed"?: boolean,"order_id": string,"status"?: Database["public"]['Enums']["delivery_status"],"updated_at"?: string,"vendor_id": string,"window_end": string,"window_start": string
                  }
                  Update: {
                    "courier_name"?: string | null,"created_at"?: string,"deliver_on"?: string,"delivered_at"?: string | null,"delivered_photo_path"?: string | null,"dispatched_at"?: string | null,"eta_from"?: string | null,"eta_to"?: string | null,"failure_reason"?: string | null,"id"?: string,"kitchen_closed"?: boolean,"order_id"?: string,"status"?: Database["public"]['Enums']["delivery_status"],"updated_at"?: string,"vendor_id"?: string,"window_end"?: string,"window_start"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "deliveries_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deliveries_vendor_id_fkey"
      columns: ["vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["id"]
    }
                  ]
                },"issues": {
                  Row: {
                    "created_at": string,"customer_id": string | null,"delivery_id": string,"description": string,"id": string,"kind": Database["public"]['Enums']["issue_kind"],"kitchen_at_fault": boolean | null,"order_id": string,"photo_path": string | null,"refund_cents": number | null,"resolution_note": string | null,"resolved_at": string | null,"resolved_by": string | null,"status": Database["public"]['Enums']["issue_status"],"stripe_refund_id": string | null,"vendor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"customer_id"?: string | null,"delivery_id": string,"description": string,"id"?: string,"kind": Database["public"]['Enums']["issue_kind"],"kitchen_at_fault"?: boolean | null,"order_id": string,"photo_path"?: string | null,"refund_cents"?: number | null,"resolution_note"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"status"?: Database["public"]['Enums']["issue_status"],"stripe_refund_id"?: string | null,"vendor_id": string
                  }
                  Update: {
                    "created_at"?: string,"customer_id"?: string | null,"delivery_id"?: string,"description"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["issue_kind"],"kitchen_at_fault"?: boolean | null,"order_id"?: string,"photo_path"?: string | null,"refund_cents"?: number | null,"resolution_note"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"status"?: Database["public"]['Enums']["issue_status"],"stripe_refund_id"?: string | null,"vendor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "issues_delivery_id_fkey"
      columns: ["delivery_id"]
isOneToOne: true
      referencedRelation: "deliveries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "issues_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "issues_vendor_id_fkey"
      columns: ["vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["id"]
    }
                  ]
                },"job_runs": {
                  Row: {
                    "attempts": number,"error": string | null,"finished_at": string | null,"id": number,"job": string,"result": NonNullable<Json>,"run_on": string,"started_at": string,"status": Database["public"]['Enums']["job_run_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"error"?: string | null,"finished_at"?: string | null,"id"?: never,"job": string,"result"?: NonNullable<Json>,"run_on": string,"started_at"?: string,"status"?: Database["public"]['Enums']["job_run_status"]
                  }
                  Update: {
                    "attempts"?: number,"error"?: string | null,"finished_at"?: string | null,"id"?: never,"job"?: string,"result"?: NonNullable<Json>,"run_on"?: string,"started_at"?: string,"status"?: Database["public"]['Enums']["job_run_status"]
                  }
                  Relationships: [
                    
                  ]
                },"kitchen_contracts": {
                  Row: {
                    "body": string,"created_at": string,"created_by": string | null,"id": string,"sent_at": string | null,"sent_by": string | null,"signed_at": string | null,"signed_by": string | null,"signed_name": string | null,"status": Database["public"]['Enums']["contract_status"],"title": string,"updated_at": string,"vendor_id": string,"version": number,"withdrawn_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"sent_at"?: string | null,"sent_by"?: string | null,"signed_at"?: string | null,"signed_by"?: string | null,"signed_name"?: string | null,"status"?: Database["public"]['Enums']["contract_status"],"title": string,"updated_at"?: string,"vendor_id": string,"version": number,"withdrawn_at"?: string | null
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"sent_at"?: string | null,"sent_by"?: string | null,"signed_at"?: string | null,"signed_by"?: string | null,"signed_name"?: string | null,"status"?: Database["public"]['Enums']["contract_status"],"title"?: string,"updated_at"?: string,"vendor_id"?: string,"version"?: number,"withdrawn_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "kitchen_contracts_vendor_id_fkey"
      columns: ["vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["id"]
    }
                  ]
                },"kitchen_prospects": {
                  Row: {
                    "areas_note": string | null,"base_city": string | null,"checked_on": string,"created_at": string,"cuisine": string | null,"email": string | null,"found_by": string,"id": string,"instagram": string | null,"kind": string,"last_emailed_at": string | null,"latest_check": Json | null,"latest_check_at": string | null,"name": string,"notes": string | null,"phone": string | null,"price_note": string | null,"serves": (string)[],"source_url": string,"status": string,"unsubscribe_token": string,"updated_at": string,"website": string | null,"website_host": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "areas_note"?: string | null,"base_city"?: string | null,"checked_on": string,"created_at"?: string,"cuisine"?: string | null,"email"?: string | null,"found_by"?: string,"id"?: string,"instagram"?: string | null,"kind": string,"last_emailed_at"?: string | null,"latest_check"?: Json | null,"latest_check_at"?: string | null,"name": string,"notes"?: string | null,"phone"?: string | null,"price_note"?: string | null,"serves"?: (string)[],"source_url": string,"status"?: string,"unsubscribe_token"?: string,"updated_at"?: string,"website"?: string | null,"website_host"?: never
                  }
                  Update: {
                    "areas_note"?: string | null,"base_city"?: string | null,"checked_on"?: string,"created_at"?: string,"cuisine"?: string | null,"email"?: string | null,"found_by"?: string,"id"?: string,"instagram"?: string | null,"kind"?: string,"last_emailed_at"?: string | null,"latest_check"?: Json | null,"latest_check_at"?: string | null,"name"?: string,"notes"?: string | null,"phone"?: string | null,"price_note"?: string | null,"serves"?: (string)[],"source_url"?: string,"status"?: string,"unsubscribe_token"?: string,"updated_at"?: string,"website"?: string | null,"website_host"?: never
                  }
                  Relationships: [
                    {
      foreignKeyName: "kitchen_prospects_base_city_fkey"
      columns: ["base_city"]
isOneToOne: false
      referencedRelation: "service_cities"
      referencedColumns: ["city"]
    }
                  ]
                },"kitchen_review_summaries": {
                  Row: {
                    "latest_review_at": string,"made_at": string,"review_count": number,"summary": string,"vendor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "latest_review_at": string,"made_at"?: string,"review_count": number,"summary": string,"vendor_id": string
                  }
                  Update: {
                    "latest_review_at"?: string,"made_at"?: string,"review_count"?: number,"summary"?: string,"vendor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "kitchen_review_summaries_vendor_id_fkey"
      columns: ["vendor_id"]
isOneToOne: true
      referencedRelation: "vendors"
      referencedColumns: ["id"]
    }
                  ]
                },"kitchen_rule_book_shares": {
                  Row: {
                    "body": string,"id": string,"shared_at": string,"shared_by": string | null,"vendor_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"id"?: string,"shared_at"?: string,"shared_by"?: string | null,"vendor_id": string,"version": number
                  }
                  Update: {
                    "body"?: string,"id"?: string,"shared_at"?: string,"shared_by"?: string | null,"vendor_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "kitchen_rule_book_shares_vendor_id_fkey"
      columns: ["vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "kitchen_rule_book_shares_version_fkey"
      columns: ["version"]
isOneToOne: false
      referencedRelation: "kitchen_rule_books"
      referencedColumns: ["version"]
    }
                  ]
                },"kitchen_rule_books": {
                  Row: {
                    "body": string,"created_at": string,"created_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"created_by"?: string | null,"version": number
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"created_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"kitchen_waitlist": {
                  Row: {
                    "created_at": string,"customer_id": string,"id": string,"left_at": string | null,"notified_at": string | null,"plan_id": string,"vendor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"customer_id": string,"id"?: string,"left_at"?: string | null,"notified_at"?: string | null,"plan_id": string,"vendor_id": string
                  }
                  Update: {
                    "created_at"?: string,"customer_id"?: string,"id"?: string,"left_at"?: string | null,"notified_at"?: string | null,"plan_id"?: string,"vendor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "kitchen_waitlist_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "kitchen_waitlist_vendor_id_fkey"
      columns: ["vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["id"]
    }
                  ]
                },"ledger_entries": {
                  Row: {
                    "amount_cents": number,"created_at": string,"currency": string,"id": string,"kind": Database["public"]['Enums']["ledger_kind"],"note": string | null,"order_id": string | null,"stripe_object_id": string | null,"vendor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"created_at"?: string,"currency"?: string,"id"?: string,"kind": Database["public"]['Enums']["ledger_kind"],"note"?: string | null,"order_id"?: string | null,"stripe_object_id"?: string | null,"vendor_id": string
                  }
                  Update: {
                    "amount_cents"?: number,"created_at"?: string,"currency"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["ledger_kind"],"note"?: string | null,"order_id"?: string | null,"stripe_object_id"?: string | null,"vendor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ledger_entries_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ledger_entries_vendor_id_fkey"
      columns: ["vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["id"]
    }
                  ]
                },"menu_items": {
                  Row: {
                    "allergens_contains": (string)[],"allergens_may_contain": (string)[],"created_at": string,"deleted_at": string | null,"description": string | null,"diets": (string)[],"id": string,"name": string,"sort_order": number,"updated_at": string,"vendor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allergens_contains"?: (string)[],"allergens_may_contain"?: (string)[],"created_at"?: string,"deleted_at"?: string | null,"description"?: string | null,"diets": (string)[],"id"?: string,"name": string,"sort_order"?: number,"updated_at"?: string,"vendor_id": string
                  }
                  Update: {
                    "allergens_contains"?: (string)[],"allergens_may_contain"?: (string)[],"created_at"?: string,"deleted_at"?: string | null,"description"?: string | null,"diets"?: (string)[],"id"?: string,"name"?: string,"sort_order"?: number,"updated_at"?: string,"vendor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "menu_items_vendor_id_fkey"
      columns: ["vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "accepted_at": string | null,"cancel_cutoff_hours": number | null,"cancel_ends_on": string | null,"cancel_notice_weeks": number | null,"cancel_refund_cents": number | null,"cancel_refund_id": string | null,"cancelled_at": string | null,"catering_quote_id": string | null,"code": string,"commission_bps": number,"commission_cents": number,"created_at": string,"credit_cents": number,"credit_id": string | null,"currency": string,"customer_id": string | null,"customer_name": string,"customer_source": Database["public"]['Enums']["customer_source"] | null,"decline_reason": string | null,"decline_refund_id": string | null,"decline_refund_status": string | null,"declined_at": string | null,"delivery_address": string,"delivery_city": string,"delivery_fee_cents": number,"delivery_notes": string | null,"delivery_phone": string | null,"exit_cancelled_meals": number,"exit_notified_at": string | null,"exit_refund_cents": number,"exit_refund_id": string | null,"gift_email": string | null,"gift_from": string | null,"gift_message": string | null,"gift_notified_at": string | null,"gst_number": string | null,"id": string,"is_gift": boolean,"meals": number,"paid_at": string | null,"plan_id": string | null,"plan_kind": Database["public"]['Enums']["plan_kind"] | null,"plan_name": string | null,"refunded_cents": number,"renewal_reminded_at": string | null,"starts_on": string,"status": Database["public"]['Enums']["order_status"],"stripe_checkout_session_id": string | null,"stripe_payment_intent_id": string | null,"subtotal_cents": number,"tax_cents": number,"tax_rate_bps": number | null,"total_cents": number,"updated_at": string,"vendor_id": string,"what_is_in_a_meal": string | null,"cancel_plan": {
              "ends_on": string,"kept": number,"refund_cents": number
            } | null,"order_cancellable": boolean | null
                  }
                  ComputedFields: "cancel_plan" | "order_cancellable"
                  Insert: {
                    "accepted_at"?: string | null,"cancel_cutoff_hours"?: number | null,"cancel_ends_on"?: string | null,"cancel_notice_weeks"?: number | null,"cancel_refund_cents"?: number | null,"cancel_refund_id"?: string | null,"cancelled_at"?: string | null,"catering_quote_id"?: string | null,"code"?: string,"commission_bps": number,"commission_cents": number,"created_at"?: string,"credit_cents"?: number,"credit_id"?: string | null,"currency"?: string,"customer_id"?: string | null,"customer_name": string,"customer_source"?: Database["public"]['Enums']["customer_source"] | null,"decline_reason"?: string | null,"decline_refund_id"?: string | null,"decline_refund_status"?: string | null,"declined_at"?: string | null,"delivery_address": string,"delivery_city": string,"delivery_fee_cents": number,"delivery_notes"?: string | null,"delivery_phone"?: string | null,"exit_cancelled_meals"?: number,"exit_notified_at"?: string | null,"exit_refund_cents"?: number,"exit_refund_id"?: string | null,"gift_email"?: string | null,"gift_from"?: string | null,"gift_message"?: string | null,"gift_notified_at"?: string | null,"gst_number"?: string | null,"id"?: string,"is_gift"?: boolean,"meals": number,"paid_at"?: string | null,"plan_id"?: string | null,"plan_kind"?: Database["public"]['Enums']["plan_kind"] | null,"plan_name"?: string | null,"refunded_cents"?: number,"renewal_reminded_at"?: string | null,"starts_on": string,"status"?: Database["public"]['Enums']["order_status"],"stripe_checkout_session_id"?: string | null,"stripe_payment_intent_id"?: string | null,"subtotal_cents": number,"tax_cents"?: number,"tax_rate_bps"?: number | null,"total_cents": number,"updated_at"?: string,"vendor_id": string,"what_is_in_a_meal"?: string | null
                  }
                  Update: {
                    "accepted_at"?: string | null,"cancel_cutoff_hours"?: number | null,"cancel_ends_on"?: string | null,"cancel_notice_weeks"?: number | null,"cancel_refund_cents"?: number | null,"cancel_refund_id"?: string | null,"cancelled_at"?: string | null,"catering_quote_id"?: string | null,"code"?: string,"commission_bps"?: number,"commission_cents"?: number,"created_at"?: string,"credit_cents"?: number,"credit_id"?: string | null,"currency"?: string,"customer_id"?: string | null,"customer_name"?: string,"customer_source"?: Database["public"]['Enums']["customer_source"] | null,"decline_reason"?: string | null,"decline_refund_id"?: string | null,"decline_refund_status"?: string | null,"declined_at"?: string | null,"delivery_address"?: string,"delivery_city"?: string,"delivery_fee_cents"?: number,"delivery_notes"?: string | null,"delivery_phone"?: string | null,"exit_cancelled_meals"?: number,"exit_notified_at"?: string | null,"exit_refund_cents"?: number,"exit_refund_id"?: string | null,"gift_email"?: string | null,"gift_from"?: string | null,"gift_message"?: string | null,"gift_notified_at"?: string | null,"gst_number"?: string | null,"id"?: string,"is_gift"?: boolean,"meals"?: number,"paid_at"?: string | null,"plan_id"?: string | null,"plan_kind"?: Database["public"]['Enums']["plan_kind"] | null,"plan_name"?: string | null,"refunded_cents"?: number,"renewal_reminded_at"?: string | null,"starts_on"?: string,"status"?: Database["public"]['Enums']["order_status"],"stripe_checkout_session_id"?: string | null,"stripe_payment_intent_id"?: string | null,"subtotal_cents"?: number,"tax_cents"?: number,"tax_rate_bps"?: number | null,"total_cents"?: number,"updated_at"?: string,"vendor_id"?: string,"what_is_in_a_meal"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_catering_quote_fk"
      columns: ["catering_quote_id"]
isOneToOne: false
      referencedRelation: "catering_quotes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_credit_id_fkey"
      columns: ["credit_id"]
isOneToOne: false
      referencedRelation: "customer_credits"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_delivery_city_fkey"
      columns: ["delivery_city"]
isOneToOne: false
      referencedRelation: "service_cities"
      referencedColumns: ["city"]
    },{
      foreignKeyName: "orders_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_vendor_id_fkey"
      columns: ["vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["id"]
    }
                  ]
                },"outside_kitchen_requests": {
                  Row: {
                    "customer_id": string,"kitchen_id": string,"requested_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "customer_id": string,"kitchen_id": string,"requested_at"?: string
                  }
                  Update: {
                    "customer_id"?: string,"kitchen_id"?: string,"requested_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "outside_kitchen_requests_kitchen_id_fkey"
      columns: ["kitchen_id"]
isOneToOne: false
      referencedRelation: "outside_kitchens"
      referencedColumns: ["id"]
    }
                  ]
                },"outside_kitchen_saves": {
                  Row: {
                    "customer_id": string,"kitchen_id": string,"saved_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "customer_id": string,"kitchen_id": string,"saved_at"?: string
                  }
                  Update: {
                    "customer_id"?: string,"kitchen_id"?: string,"saved_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "outside_kitchen_saves_kitchen_id_fkey"
      columns: ["kitchen_id"]
isOneToOne: false
      referencedRelation: "outside_kitchens"
      referencedColumns: ["id"]
    }
                  ]
                },"outside_kitchens": {
                  Row: {
                    "checked_on": string | null,"city": string | null,"created_at": string,"delivers_to": (string)[],"delivery_note": string | null,"id": string,"name": string,"note": string | null,"phone": string | null,"plans": NonNullable<Json>,"removed_at": string | null,"serves": (string)[],"synced_at": string,"town": string | null,"towns": (string)[],"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "checked_on"?: string | null,"city"?: string | null,"created_at"?: string,"delivers_to"?: (string)[],"delivery_note"?: string | null,"id": string,"name": string,"note"?: string | null,"phone"?: string | null,"plans"?: NonNullable<Json>,"removed_at"?: string | null,"serves"?: (string)[],"synced_at"?: string,"town"?: string | null,"towns"?: (string)[],"website"?: string | null
                  }
                  Update: {
                    "checked_on"?: string | null,"city"?: string | null,"created_at"?: string,"delivers_to"?: (string)[],"delivery_note"?: string | null,"id"?: string,"name"?: string,"note"?: string | null,"phone"?: string | null,"plans"?: NonNullable<Json>,"removed_at"?: string | null,"serves"?: (string)[],"synced_at"?: string,"town"?: string | null,"towns"?: (string)[],"website"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "outside_kitchens_city_fkey"
      columns: ["city"]
isOneToOne: false
      referencedRelation: "service_cities"
      referencedColumns: ["city"]
    }
                  ]
                },"payouts": {
                  Row: {
                    "amount_cents": number,"balance_cents": number,"created_at": string,"currency": string,"decided_at": string | null,"decided_by": string | null,"failure_code": string | null,"held_cents": number,"id": string,"note": string | null,"reserve_cents": number,"run_on": string,"status": Database["public"]['Enums']["payout_status"],"stripe_payout_id": string | null,"vendor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"balance_cents": number,"created_at"?: string,"currency"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"failure_code"?: string | null,"held_cents": number,"id"?: string,"note"?: string | null,"reserve_cents": number,"run_on": string,"status"?: Database["public"]['Enums']["payout_status"],"stripe_payout_id"?: string | null,"vendor_id": string
                  }
                  Update: {
                    "amount_cents"?: number,"balance_cents"?: number,"created_at"?: string,"currency"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"failure_code"?: string | null,"held_cents"?: number,"id"?: string,"note"?: string | null,"reserve_cents"?: number,"run_on"?: string,"status"?: Database["public"]['Enums']["payout_status"],"stripe_payout_id"?: string | null,"vendor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payouts_vendor_id_fkey"
      columns: ["vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["id"]
    }
                  ]
                },"permit_reminders": {
                  Row: {
                    "created_at": string,"days_before": number,"emailed_at": string | null,"id": number,"permit_expires_on": string,"vendor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"days_before": number,"emailed_at"?: string | null,"id"?: never,"permit_expires_on": string,"vendor_id": string
                  }
                  Update: {
                    "created_at"?: string,"days_before"?: number,"emailed_at"?: string | null,"id"?: never,"permit_expires_on"?: string,"vendor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "permit_reminders_vendor_id_fkey"
      columns: ["vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["id"]
    }
                  ]
                },"plan_templates": {
                  Row: {
                    "active": boolean,"created_at": string,"id": string,"kind": Database["public"]['Enums']["plan_kind"],"meals": number,"name": string,"note": string | null,"sort_order": number,"updated_at": string,"what_is_in_a_meal": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"id"?: string,"kind": Database["public"]['Enums']["plan_kind"],"meals": number,"name": string,"note"?: string | null,"sort_order"?: number,"updated_at"?: string,"what_is_in_a_meal": string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["plan_kind"],"meals"?: number,"name"?: string,"note"?: string | null,"sort_order"?: number,"updated_at"?: string,"what_is_in_a_meal"?: string
                  }
                  Relationships: [
                    
                  ]
                },"plans": {
                  Row: {
                    "active": boolean,"created_at": string,"currency": string,"deleted_at": string | null,"id": string,"kind": Database["public"]['Enums']["plan_kind"],"meals": number,"name": string,"price_cents": number,"protein_grams": number | null,"styles": (string)[],"updated_at": string,"vendor_id": string,"what_is_in_a_meal": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"currency"?: string,"deleted_at"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["plan_kind"],"meals": number,"name": string,"price_cents": number,"protein_grams"?: number | null,"styles"?: (string)[],"updated_at"?: string,"vendor_id": string,"what_is_in_a_meal": string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"currency"?: string,"deleted_at"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["plan_kind"],"meals"?: number,"name"?: string,"price_cents"?: number,"protein_grams"?: number | null,"styles"?: (string)[],"updated_at"?: string,"vendor_id"?: string,"what_is_in_a_meal"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "plans_vendor_id_fkey"
      columns: ["vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["id"]
    }
                  ]
                },"platform_settings": {
                  Row: {
                    "business_mailing_address": string | null,"catering_min_days_ahead": number,"change_cutoff_hours": number,"checkout_hold_minutes": number,"credit_amount_cents": number,"credit_days": number,"credit_every_cents": number,"credit_min_order_cents": number,"default_cancel_notice_weeks": number,"default_catering_cancel_hours": number,"default_commission_bps": number,"default_first_payout_delay_days": number,"default_new_kitchen_daily_order_limit": number | null,"default_new_kitchen_days": number,"default_payout_frequency": Database["public"]['Enums']["payout_frequency"],"default_payout_weekday": number,"default_reserve_bps": number,"found_intro_months": number,"found_later_commission_bps": number,"gst_rate_bps": number,"home_design": string,"id": boolean,"kitchen_link_days": number,"launch_credit_cents": number,"leaving_notice_days": number,"own_claim_days": number,"own_customer_commission_bps": number,"own_welcome_credit_cents": number,"referral_credit_cents": number,"referral_monthly_limit": number,"tiffy_daily_neurons": number,"tiffy_on": boolean,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "business_mailing_address"?: string | null,"catering_min_days_ahead"?: number,"change_cutoff_hours"?: number,"checkout_hold_minutes"?: number,"credit_amount_cents"?: number,"credit_days"?: number,"credit_every_cents"?: number,"credit_min_order_cents"?: number,"default_cancel_notice_weeks"?: number,"default_catering_cancel_hours"?: number,"default_commission_bps"?: number,"default_first_payout_delay_days"?: number,"default_new_kitchen_daily_order_limit"?: number | null,"default_new_kitchen_days"?: number,"default_payout_frequency"?: Database["public"]['Enums']["payout_frequency"],"default_payout_weekday"?: number,"default_reserve_bps"?: number,"found_intro_months"?: number,"found_later_commission_bps"?: number,"gst_rate_bps"?: number,"home_design"?: string,"id"?: boolean,"kitchen_link_days"?: number,"launch_credit_cents"?: number,"leaving_notice_days"?: number,"own_claim_days"?: number,"own_customer_commission_bps"?: number,"own_welcome_credit_cents"?: number,"referral_credit_cents"?: number,"referral_monthly_limit"?: number,"tiffy_daily_neurons"?: number,"tiffy_on"?: boolean,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "business_mailing_address"?: string | null,"catering_min_days_ahead"?: number,"change_cutoff_hours"?: number,"checkout_hold_minutes"?: number,"credit_amount_cents"?: number,"credit_days"?: number,"credit_every_cents"?: number,"credit_min_order_cents"?: number,"default_cancel_notice_weeks"?: number,"default_catering_cancel_hours"?: number,"default_commission_bps"?: number,"default_first_payout_delay_days"?: number,"default_new_kitchen_daily_order_limit"?: number | null,"default_new_kitchen_days"?: number,"default_payout_frequency"?: Database["public"]['Enums']["payout_frequency"],"default_payout_weekday"?: number,"default_reserve_bps"?: number,"found_intro_months"?: number,"found_later_commission_bps"?: number,"gst_rate_bps"?: number,"home_design"?: string,"id"?: boolean,"kitchen_link_days"?: number,"launch_credit_cents"?: number,"leaving_notice_days"?: number,"own_claim_days"?: number,"own_customer_commission_bps"?: number,"own_welcome_credit_cents"?: number,"referral_credit_cents"?: number,"referral_monthly_limit"?: number,"tiffy_daily_neurons"?: number,"tiffy_on"?: boolean,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"price_alerts": {
                  Row: {
                    "consent_text": string,"consent_version": string,"consented_at": string,"customer_id": string,"stopped_at": string | null,"unsubscribe_token": string
                  }
                  ComputedFields: never
                  Insert: {
                    "consent_text": string,"consent_version": string,"consented_at"?: string,"customer_id": string,"stopped_at"?: string | null,"unsubscribe_token"?: string
                  }
                  Update: {
                    "consent_text"?: string,"consent_version"?: string,"consented_at"?: string,"customer_id"?: string,"stopped_at"?: string | null,"unsubscribe_token"?: string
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
                },"prospect_emails": {
                  Row: {
                    "body": string,"id": string,"prospect_id": string,"resend_id": string | null,"sent_at": string,"sent_by": string | null,"subject": string,"to_email": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"id"?: string,"prospect_id": string,"resend_id"?: string | null,"sent_at"?: string,"sent_by"?: string | null,"subject": string,"to_email": string
                  }
                  Update: {
                    "body"?: string,"id"?: string,"prospect_id"?: string,"resend_id"?: string | null,"sent_at"?: string,"sent_by"?: string | null,"subject"?: string,"to_email"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "prospect_emails_prospect_id_fkey"
      columns: ["prospect_id"]
isOneToOne: false
      referencedRelation: "kitchen_prospects"
      referencedColumns: ["id"]
    }
                  ]
                },"prospect_searches": {
                  Row: {
                    "added": number,"city": string,"id": number,"results": number,"searched_at": string,"searched_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "added": number,"city": string,"id"?: never,"results": number,"searched_at"?: string,"searched_by"?: string | null
                  }
                  Update: {
                    "added"?: number,"city"?: string,"id"?: never,"results"?: number,"searched_at"?: string,"searched_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "prospect_searches_city_fkey"
      columns: ["city"]
isOneToOne: false
      referencedRelation: "service_cities"
      referencedColumns: ["city"]
    }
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
                },"reconciliation_findings": {
                  Row: {
                    "actual_cents": number,"created_at": string,"expected_cents": number,"id": string,"kind": string,"order_id": string | null,"resolution_note": string | null,"resolved_at": string | null,"resolved_by": string | null,"run_on": string,"subject": string,"vendor_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actual_cents": number,"created_at"?: string,"expected_cents": number,"id"?: string,"kind": string,"order_id"?: string | null,"resolution_note"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"run_on": string,"subject": string,"vendor_id"?: string | null
                  }
                  Update: {
                    "actual_cents"?: number,"created_at"?: string,"expected_cents"?: number,"id"?: string,"kind"?: string,"order_id"?: string | null,"resolution_note"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"run_on"?: string,"subject"?: string,"vendor_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "reconciliation_findings_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reconciliation_findings_vendor_id_fkey"
      columns: ["vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["id"]
    }
                  ]
                },"referral_codes": {
                  Row: {
                    "code": string,"created_at": string,"customer_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"customer_id": string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"customer_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"referrals": {
                  Row: {
                    "created_at": string,"credit_id": string | null,"id": string,"referred_email": string,"referrer_id": string,"rewarded_at": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"credit_id"?: string | null,"id"?: string,"referred_email": string,"referrer_id": string,"rewarded_at"?: string | null,"status"?: string
                  }
                  Update: {
                    "created_at"?: string,"credit_id"?: string | null,"id"?: string,"referred_email"?: string,"referrer_id"?: string,"rewarded_at"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "referrals_credit_id_fkey"
      columns: ["credit_id"]
isOneToOne: false
      referencedRelation: "customer_credits"
      referencedColumns: ["id"]
    }
                  ]
                },"reviews": {
                  Row: {
                    "city": string,"comment": string | null,"created_at": string,"customer_id": string | null,"hidden_at": string | null,"hidden_reason": string | null,"id": string,"on_time": number,"order_id": string,"portion": number,"taste": number,"updated_at": string,"vendor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "city": string,"comment"?: string | null,"created_at"?: string,"customer_id"?: string | null,"hidden_at"?: string | null,"hidden_reason"?: string | null,"id"?: string,"on_time": number,"order_id": string,"portion": number,"taste": number,"updated_at"?: string,"vendor_id": string
                  }
                  Update: {
                    "city"?: string,"comment"?: string | null,"created_at"?: string,"customer_id"?: string | null,"hidden_at"?: string | null,"hidden_reason"?: string | null,"id"?: string,"on_time"?: number,"order_id"?: string,"portion"?: number,"taste"?: number,"updated_at"?: string,"vendor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reviews_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_vendor_id_fkey"
      columns: ["vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["id"]
    }
                  ]
                },"service_cities": {
                  Row: {
                    "added_at": string | null,"added_by": string | null,"built_in": boolean,"centre_lat": number | null,"centre_lng": number | null,"city": string,"health_authority": string | null,"label": string | null,"opened_at": string | null,"orders_open": boolean,"region": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "added_at"?: string | null,"added_by"?: string | null,"built_in"?: boolean,"centre_lat"?: number | null,"centre_lng"?: number | null,"city": string,"health_authority"?: string | null,"label"?: string | null,"opened_at"?: string | null,"orders_open"?: boolean,"region"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "added_at"?: string | null,"added_by"?: string | null,"built_in"?: boolean,"centre_lat"?: number | null,"centre_lng"?: number | null,"city"?: string,"health_authority"?: string | null,"label"?: string | null,"opened_at"?: string | null,"orders_open"?: boolean,"region"?: string | null,"updated_at"?: string,"updated_by"?: string | null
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
                },"tiffy_translations": {
                  Row: {
                    "created_at": string,"key": string,"lang": string,"translation": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"key": string,"lang": string,"translation": string
                  }
                  Update: {
                    "created_at"?: string,"key"?: string,"lang"?: string,"translation"?: string
                  }
                  Relationships: [
                    
                  ]
                },"tiffy_usage": {
                  Row: {
                    "calls": number,"day": string,"feature": string,"neurons": number
                  }
                  ComputedFields: never
                  Insert: {
                    "calls"?: number,"day": string,"feature": string,"neurons"?: number
                  }
                  Update: {
                    "calls"?: number,"day"?: string,"feature"?: string,"neurons"?: number
                  }
                  Relationships: [
                    
                  ]
                },"vendor_closed_dates": {
                  Row: {
                    "closed_on": string,"created_at": string,"reason": string | null,"vendor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_on": string,"created_at"?: string,"reason"?: string | null,"vendor_id": string
                  }
                  Update: {
                    "closed_on"?: string,"created_at"?: string,"reason"?: string | null,"vendor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vendor_closed_dates_vendor_id_fkey"
      columns: ["vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["id"]
    }
                  ]
                },"vendor_delivery_days": {
                  Row: {
                    "vendor_id": string,"weekday": number,"window_end": string,"window_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "vendor_id": string,"weekday": number,"window_end": string,"window_start": string
                  }
                  Update: {
                    "vendor_id"?: string,"weekday"?: number,"window_end"?: string,"window_start"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vendor_delivery_days_vendor_id_fkey"
      columns: ["vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["id"]
    }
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
                },"vendor_menu_days": {
                  Row: {
                    "menu_item_id": string,"served_on": string,"vendor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "menu_item_id": string,"served_on": string,"vendor_id": string
                  }
                  Update: {
                    "menu_item_id"?: string,"served_on"?: string,"vendor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vendor_menu_days_menu_item_id_vendor_id_fkey"
      columns: ["menu_item_id","vendor_id"]
isOneToOne: false
      referencedRelation: "menu_items"
      referencedColumns: ["id","vendor_id"]
    },{
      foreignKeyName: "vendor_menu_days_vendor_id_fkey"
      columns: ["vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["id"]
    }
                  ]
                },"vendor_zones": {
                  Row: {
                    "city": string,"created_at": string,"vendor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "city": string,"created_at"?: string,"vendor_id": string
                  }
                  Update: {
                    "city"?: string,"created_at"?: string,"vendor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vendor_zones_city_fkey"
      columns: ["city"]
isOneToOne: false
      referencedRelation: "service_cities"
      referencedColumns: ["city"]
    },{
      foreignKeyName: "vendor_zones_vendor_id_fkey"
      columns: ["vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["id"]
    }
                  ]
                },"vendors": {
                  Row: {
                    "about": string | null,"agreement_accepted_at": string | null,"agreement_terms": Json | null,"agreement_version": string | null,"base_city": string,"business_name": string,"cancel_notice_weeks": number | null,"catering_cancel_hours": number | null,"charges_gst": boolean,"commission_bps": number | null,"created_at": string,"currency": string,"daily_capacity": number | null,"deleted_at": string | null,"delivery_fee_cents": number,"first_approved_at": string | null,"first_payout_delay_days": number | null,"gst_number": string | null,"id": string,"invite_code": string | null,"is_test": boolean,"leaving_on": string | null,"leaving_reason": string | null,"leaving_requested_at": string | null,"min_order_cents": number,"new_kitchen_daily_order_limit": number | null,"new_kitchen_days": number | null,"offers_catering": boolean,"owner_id": string,"payout_frequency": Database["public"]['Enums']["payout_frequency"] | null,"payout_weekday": number | null,"payouts_enabled": boolean,"permit_checked_at": string | null,"permit_checked_by": string | null,"permit_expires_on": string | null,"phone": string,"reserve_bps": number | null,"review_note": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"slug": string,"status": Database["public"]['Enums']["vendor_status"],"stripe_account_id": string | null,"stripe_details_due": boolean,"stripe_payout_failed_at": string | null,"submitted_at": string | null,"terms_note": string | null,"updated_at": string,"vendor_is_listed": boolean | null,"vendor_is_live": boolean | null
                  }
                  ComputedFields: "vendor_is_listed" | "vendor_is_live"
                  Insert: {
                    "about"?: string | null,"agreement_accepted_at"?: string | null,"agreement_terms"?: Json | null,"agreement_version"?: string | null,"base_city": string,"business_name": string,"cancel_notice_weeks"?: number | null,"catering_cancel_hours"?: number | null,"charges_gst"?: boolean,"commission_bps"?: number | null,"created_at"?: string,"currency"?: string,"daily_capacity"?: number | null,"deleted_at"?: string | null,"delivery_fee_cents"?: number,"first_approved_at"?: string | null,"first_payout_delay_days"?: number | null,"gst_number"?: string | null,"id"?: string,"invite_code"?: string | null,"is_test"?: boolean,"leaving_on"?: string | null,"leaving_reason"?: string | null,"leaving_requested_at"?: string | null,"min_order_cents"?: number,"new_kitchen_daily_order_limit"?: number | null,"new_kitchen_days"?: number | null,"offers_catering"?: boolean,"owner_id": string,"payout_frequency"?: Database["public"]['Enums']["payout_frequency"] | null,"payout_weekday"?: number | null,"payouts_enabled"?: boolean,"permit_checked_at"?: string | null,"permit_checked_by"?: string | null,"permit_expires_on"?: string | null,"phone": string,"reserve_bps"?: number | null,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"slug": string,"status"?: Database["public"]['Enums']["vendor_status"],"stripe_account_id"?: string | null,"stripe_details_due"?: boolean,"stripe_payout_failed_at"?: string | null,"submitted_at"?: string | null,"terms_note"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "about"?: string | null,"agreement_accepted_at"?: string | null,"agreement_terms"?: Json | null,"agreement_version"?: string | null,"base_city"?: string,"business_name"?: string,"cancel_notice_weeks"?: number | null,"catering_cancel_hours"?: number | null,"charges_gst"?: boolean,"commission_bps"?: number | null,"created_at"?: string,"currency"?: string,"daily_capacity"?: number | null,"deleted_at"?: string | null,"delivery_fee_cents"?: number,"first_approved_at"?: string | null,"first_payout_delay_days"?: number | null,"gst_number"?: string | null,"id"?: string,"invite_code"?: string | null,"is_test"?: boolean,"leaving_on"?: string | null,"leaving_reason"?: string | null,"leaving_requested_at"?: string | null,"min_order_cents"?: number,"new_kitchen_daily_order_limit"?: number | null,"new_kitchen_days"?: number | null,"offers_catering"?: boolean,"owner_id"?: string,"payout_frequency"?: Database["public"]['Enums']["payout_frequency"] | null,"payout_weekday"?: number | null,"payouts_enabled"?: boolean,"permit_checked_at"?: string | null,"permit_checked_by"?: string | null,"permit_expires_on"?: string | null,"phone"?: string,"reserve_bps"?: number | null,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"slug"?: string,"status"?: Database["public"]['Enums']["vendor_status"],"stripe_account_id"?: string | null,"stripe_details_due"?: boolean,"stripe_payout_failed_at"?: string | null,"submitted_at"?: string | null,"terms_note"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vendors_base_city_fkey"
      columns: ["base_city"]
isOneToOne: false
      referencedRelation: "service_cities"
      referencedColumns: ["city"]
    }
                  ]
                },"waitlist_students": {
                  Row: {
                    "budget_range": string | null,"campus": string | null,"city": string | null,"consent_at": string | null,"consent_email": boolean,"consent_text": string | null,"consent_version": string | null,"created_at": string,"cuisines": (string)[],"deleted_at": string | null,"diets": (string)[],"email": string,"first_name": string | null,"id": string,"phone": string | null,"postal_prefix": string | null,"preferred_start": string | null,"town": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "budget_range"?: string | null,"campus"?: string | null,"city"?: string | null,"consent_at"?: string | null,"consent_email"?: boolean,"consent_text"?: string | null,"consent_version"?: string | null,"created_at"?: string,"cuisines"?: (string)[],"deleted_at"?: string | null,"diets"?: (string)[],"email": string,"first_name"?: string | null,"id"?: string,"phone"?: string | null,"postal_prefix"?: string | null,"preferred_start"?: string | null,"town"?: string | null
                  }
                  Update: {
                    "budget_range"?: string | null,"campus"?: string | null,"city"?: string | null,"consent_at"?: string | null,"consent_email"?: boolean,"consent_text"?: string | null,"consent_version"?: string | null,"created_at"?: string,"cuisines"?: (string)[],"deleted_at"?: string | null,"diets"?: (string)[],"email"?: string,"first_name"?: string | null,"id"?: string,"phone"?: string | null,"postal_prefix"?: string | null,"preferred_start"?: string | null,"town"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "waitlist_students_city_fkey"
      columns: ["city"]
isOneToOne: false
      referencedRelation: "service_cities"
      referencedColumns: ["city"]
    }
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
                    {
      foreignKeyName: "waitlist_vendors_city_fkey"
      columns: ["city"]
isOneToOne: false
      referencedRelation: "service_cities"
      referencedColumns: ["city"]
    }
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
                    {
      foreignKeyName: "waitlist_students_city_fkey"
      columns: ["city"]
isOneToOne: false
      referencedRelation: "service_cities"
      referencedColumns: ["city"]
    }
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
            "accept_catering_quote":
{ Args: { "p_address": string,"p_customer_name": string,"p_notes": string,"p_phone": string,"p_quote": string }; Returns: string
                           },
"accept_order":
{ Args: { "p_order": string }; Returns: undefined
                           },
"accept_vendor_agreement":
{ Args: { "p_version": string }; Returns: undefined
                           },
"add_community":
{ Args: { "p_campus"?: string,"p_city"?: string,"p_kind": string,"p_link": string,"p_name": string }; Returns: string
                           },
"add_found_communities":
{ Args: { "p_found": Json,"p_place": string,"p_results": number,"p_searches": number }; Returns: number
                           },
"add_found_prospects":
{ Args: { "p_city": string,"p_found": Json,"p_results": number }; Returns: number
                           },
"add_prospect":
{ Args: { "p_city": string,"p_email"?: string,"p_instagram"?: string,"p_kind": string,"p_name": string,"p_phone"?: string,"p_serves": (string)[],"p_source_url": string,"p_website"?: string }; Returns: string
                           },
"add_service_city":
{ Args: { "p_health_authority": string,"p_label": string,"p_region": string }; Returns: string
                           },
"admin_cancel_kitchen_leaving":
{ Args: { "p_vendor": string }; Returns: undefined
                           },
"admin_metrics":
{ Args: { "p_from": string,"p_to": string }; Returns: Json
                           },
"all_allergens":
{ Args: { "p_values": (string)[] }; Returns: boolean
                           },
"all_dish_diets":
{ Args: { "p_values": (string)[] }; Returns: boolean
                           },
"answer_issue":
{ Args: { "p_issue": string,"p_note": string,"p_refund_cents": number }; Returns: {
              "payment_intent": string,"refund_cents": number
            }[]
                           },
"answer_kitchen_claim":
{ Args: { "p_vendor": string,"p_yes": boolean }; Returns: undefined
                           },
"apply_prospect_check":
{ Args: { "p_id": string }; Returns: undefined
                           },
"approve_payout":
{ Args: { "p_payout": string }; Returns: {
              "amount_cents": number,"stripe_account_id": string
            }[]
                           },
"cancel_my_order":
{ Args: { "p_order": string }; Returns: {
              "payment_intent": string,"refund_cents": number,"refund_id": string
            }[]
                           },
"cancel_plan":
{ Args: { "o": Omit<Database["public"]['Tables']["orders"]['Row'], Database["public"]['Tables']["orders"]['ComputedFields']> }; Returns: {
              "ends_on": string,"kept": number,"refund_cents": number
            }[]
                           },
"cancel_refund_cents":
{ Args: { "o": Omit<Database["public"]['Tables']["orders"]['Row'], Database["public"]['Tables']["orders"]['ComputedFields']> }; Returns: number
                           },
"cancel_unpaid_order":
{ Args: { "p_order": string }; Returns: boolean
                           },
"catering_bookable":
{ Args: { "p_request": Omit<Database["public"]['Tables']["catering_requests"]['Row'], Database["public"]['Tables']["catering_requests"]['ComputedFields']> }; Returns: boolean
                           },
"catering_kitchen_matches":
{ Args: { "p_request": Omit<Database["public"]['Tables']["catering_requests"]['Row'], Database["public"]['Tables']["catering_requests"]['ComputedFields']>,"p_vendor": Omit<Database["public"]['Tables']["vendors"]['Row'], Database["public"]['Tables']["vendors"]['ComputedFields']> }; Returns: boolean
                           },
"catering_pending_checkouts":
{ Args: { "p_quote": string }; Returns: {
              "order_id": string,"stripe_checkout_session_id": string
            }[]
                           },
"catering_request_kitchens":
{ Args: { "p_request": string }; Returns: {
              "business_name": string,"owner_id": string,"vendor_id": string
            }[]
                           },
"checkout_details":
{ Args: { "p_order": string }; Returns: {
              "catering_request_id": string,"code": string,"commission_cents": number,"created_at": string,"delivery_fee_cents": number,"kitchen_name": string,"kitchen_slug": string,"meals": number,"order_id": string,"plan_name": string,"stripe_account_id": string,"subtotal_cents": number,"tax_cents": number,"total_cents": number
            }[]
                           },
"checkout_preview":
{ Args: { "p_plan": string,"p_starts_on": string }; Returns: Json
                           },
"city_coverage":
{ Args: Record<PropertyKey, never>; Returns: {
              "city": string,"kitchens": number,"orders_30_days": number,"orders_open": boolean,"waiting": number
            }[]
                           },
"city_orders_open":
{ Args: { "p_city": string }; Returns: boolean
                           },
"claim_own_customer":
{ Args: { "p_order": string }; Returns: string
                           },
"close_my_catering_request":
{ Args: { "p_request": string }; Returns: undefined
                           },
"commission_for":
{ Args: { "p_customer": string,"p_vendor": string }; Returns: {
              "bps": number,"source": Database["public"]['Enums']["customer_source"]
            }[]
                           },
"complete_order_if_done":
{ Args: { "p_order": string }; Returns: undefined
                           },
"create_catering_request":
{ Args: { "p_budget_cents"?: number,"p_city": string,"p_deliver_at": string,"p_details": string,"p_diets": (string)[],"p_event_on": string,"p_guests": number }; Returns: string
                           },
"create_my_kitchen":
{ Args: { "p_base_city": string,"p_business_name": string,"p_phone": string }; Returns: string
                           },
"credit_rules":
{ Args: Record<PropertyKey, never>; Returns: {
              "credit_amount_cents": number,"credit_days": number,"credit_every_cents": number,"credit_min_order_cents": number,"launch_credit_cents": number,"referral_credit_cents": number,"referral_monthly_limit": number
            }[]
                           },
"decline_order":
{ Args: { "p_order": string,"p_reason": string }; Returns: undefined
                           },
"delete_my_account":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"dispatch_delivery":
{ Args: { "p_courier": string,"p_delivery": string,"p_eta_from": string,"p_eta_to": string }; Returns: undefined
                           },
"dispatchable_delivery":
{ Args: { "p_delivery": string }; Returns: {
              "courier_name": string | null,
"created_at": string,
"deliver_on": string,
"delivered_at": string | null,
"delivered_photo_path": string | null,
"dispatched_at": string | null,
"eta_from": string | null,
"eta_to": string | null,
"failure_reason": string | null,
"id": string,
"kitchen_closed": boolean,
"order_id": string,
"status": Database["public"]['Enums']["delivery_status"],
"updated_at": string,
"vendor_id": string,
"window_end": string,
"window_start": string
            }
                          SetofOptions: {
        from: "*"
        to: "deliveries"
        isOneToOne: true
        isSetofReturn: false
      } },
"finish_job_run":
{ Args: { "p_error": string,"p_id": number,"p_ok": boolean,"p_result": Json }; Returns: undefined
                           },
"grant_launch_credit":
{ Args: { "p_customer": string }; Returns: undefined
                           },
"hit_rate_limit":
{ Args: { "p_key": string,"p_max": number,"p_window_seconds": number }; Returns: boolean
                           },
"home_design":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_allergen":
{ Args: { "p_value": string }; Returns: boolean
                           },
"is_dish_diet":
{ Args: { "p_value": string }; Returns: boolean
                           },
"is_service_city":
{ Args: { "p_city": string }; Returns: boolean
                           },
"is_tester":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"job_health_counts":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"join_kitchen_waitlist":
{ Args: { "p_plan": string }; Returns: string
                           },
"kitchen_catering_requests":
{ Args: Record<PropertyKey, never>; Returns: {
              "budget_cents": number,"can_quote": boolean,"city": string,"code": string,"deliver_at": string,"delivery_fee_cents": number,"details": string,"diets": (string)[],"event_on": string,"food_cents": number,"guests": number,"menu": string,"order_id": string,"quote_id": string,"quote_status": string,"request_id": string,"request_status": string,"valid_until": string
            }[]
                           },
"kitchen_health":
{ Args: { "p_from": string,"p_to": string }; Returns: {
              "business_name": string,"complaints": number,"listed": boolean,"meals_delivered": number,"meals_failed": number,"meals_on_time": number,"orders": number,"rating": number,"refunds_cents": number,"reviews": number,"vendor_id": string
            }[]
                           },
"kitchen_invite":
{ Args: { "p_code": string }; Returns: {
              "business_name": string,"link_days": number,"listed": boolean,"slug": string
            }[]
                           },
"kitchen_ledger_balances":
{ Args: Record<PropertyKey, never>; Returns: {
              "balance_cents": number,"rounding_allowance_cents": number,"stripe_account_id": string,"vendor_id": string
            }[]
                           },
"kitchen_payable":
{ Args: { "p_vendor": string }; Returns: {
              "balance_cents": number,"first_payout_on": string,"held_cents": number,"open_issues": number,"payable_cents": number,"reserve_cents": number,"reserve_until": string
            }[]
                           },
"kitchen_ratings":
{ Args: Record<PropertyKey, never>; Returns: {
              "on_time": number,"overall": number,"portion": number,"reviews": number,"slug": string,"taste": number
            }[]
                           },
"kitchen_review_summary":
{ Args: { "p_slug": string }; Returns: {
              "review_count": number,"summary": string
            }[]
                           },
"kitchen_reviews":
{ Args: { "p_slug": string }; Returns: {
              "city": string,"comment": string,"created_at": string,"on_time": number,"portion": number,"taste": number
            }[]
                           },
"kitchen_waitlist_count":
{ Args: { "p_vendor": string }; Returns: number
                           },
"leave_kitchen_waitlist":
{ Args: { "p_vendor": string }; Returns: undefined
                           },
"leave_tiffin_picks":
{ Args: { "p_last_day": string,"p_reason"?: string }; Returns: {
              "order_id": string,"refund_cents": number
            }[]
                           },
"ledger_for_charges":
{ Args: { "p_charges": (string)[],"p_payment_intents": (string)[] }; Returns: {
              "charge_id": string,"order_id": string,"recorded": boolean,"refunded_cents": number,"vendor_id": string
            }[]
                           },
"live_kitchen":
{ Args: { "p_slug": string }; Returns: Json
                           },
"live_kitchens":
{ Args: Record<PropertyKey, never>; Returns: {
              "about": string,"allergens_contains": (string)[],"allergens_may_contain": (string)[],"base_city": string,"business_name": string,"cities": (string)[],"delivery_fee_cents": number,"diets": (string)[],"dish_names": (string)[],"lowest_per_meal_cents": number,"min_order_cents": number,"slug": string,"styles": (string)[],"trial_price_cents": number,"weekdays": (number)[]
            }[]
                           },
"live_test_kitchens":
{ Args: Record<PropertyKey, never>; Returns: {
              "about": string,"allergens_contains": (string)[],"allergens_may_contain": (string)[],"base_city": string,"business_name": string,"cities": (string)[],"delivery_fee_cents": number,"diets": (string)[],"dish_names": (string)[],"lowest_per_meal_cents": number,"min_order_cents": number,"slug": string,"styles": (string)[],"trial_price_cents": number,"weekdays": (number)[]
            }[]
                           },
"mark_delivered":
{ Args: { "p_delivery": string,"p_photo_path": string }; Returns: undefined
                           },
"mark_delivery_failed":
{ Args: { "p_delivery": string,"p_reason": string }; Returns: undefined
                           },
"mark_order_paid":
{ Args: { "p_amount": number,"p_charge": string,"p_order": string,"p_payment_intent": string,"p_session": string }; Returns: boolean
                           },
"meal_changeable":
{ Args: { "d": Omit<Database["public"]['Tables']["deliveries"]['Row'], Database["public"]['Tables']["deliveries"]['ComputedFields']> }; Returns: boolean
                           },
"meals_booked":
{ Args: { "p_day": string,"p_vendor": string }; Returns: {
              "meals": number,"orders": number
            }[]
                           },
"meals_owed":
{ Args: { "p_order": string }; Returns: number
                           },
"my_catering_request":
{ Args: { "p_request": string }; Returns: Json
                           },
"my_credit_for_plan":
{ Args: { "p_plan": string }; Returns: number
                           },
"my_credits":
{ Args: Record<PropertyKey, never>; Returns: {
              "amount_cents": number,"expires_at": string,"id": string,"kind": string,"min_order_cents": number,"used_on": string
            }[]
                           },
"my_kitchen_claims":
{ Args: Record<PropertyKey, never>; Returns: {
              "business_name": string,"requested_at": string,"vendor_id": string
            }[]
                           },
"my_kitchen_invite_code":
{ Args: { "p_vendor": string }; Returns: string
                           },
"my_order":
{ Args: { "p_order": string }; Returns: Json
                           },
"my_orders":
{ Args: Record<PropertyKey, never>; Returns: {
              "code": string,"created_at": string,"id": string,"kitchen_name": string,"kitchen_slug": string,"meals": number,"meals_left": number,"next_delivery": string,"plan_name": string,"refunded_cents": number,"starts_on": string,"status": Database["public"]['Enums']["order_status"],"total_cents": number
            }[]
                           },
"my_outside_marks":
{ Args: Record<PropertyKey, never>; Returns: {
              "kitchen_id": string,"requested": boolean,"saved": boolean
            }[]
                           },
"my_referrals":
{ Args: Record<PropertyKey, never>; Returns: {
              "code": string,"joined": number,"rewarded": number
            }[]
                           },
"my_saved_kitchens":
{ Args: Record<PropertyKey, never>; Returns: {
              "checked_on": string,"delivers_to": (string)[],"delivery_note": string,"gone": boolean,"id": string,"name": string,"note": string,"phone": string,"plans": Json,"requested": boolean,"saved_at": string,"town": string,"website": string
            }[]
                           },
"my_terms_accepted":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"note_kitchen_link":
{ Args: { "p_code": string }; Returns: boolean
                           },
"open_cities":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"order_cancellable":
{ Args: { "o": Omit<Database["public"]['Tables']["orders"]['Row'], Database["public"]['Tables']["orders"]['ComputedFields']> }; Returns: boolean
                           },
"order_rules":
{ Args: Record<PropertyKey, never>; Returns: {
              "catering_min_days_ahead": number,"change_cutoff_hours": number,"default_catering_cancel_hours": number,"leaving_notice_days": number
            }[]
                           },
"outside_kitchen":
{ Args: { "p_id": string }; Returns: {
              "checked_on": string,"city": string,"delivers_to": (string)[],"delivery_note": string,"id": string,"name": string,"note": string,"phone": string,"plans": Json,"requests": number,"serves": (string)[],"town": string,"towns": (string)[],"website": string
            }[]
                           },
"outside_kitchen_demand":
{ Args: Record<PropertyKey, never>; Returns: {
              "id": string,"last_requested_at": string,"name": string,"phone": string,"removed": boolean,"requests": number,"saves": number,"town": string,"website": string
            }[]
                           },
"outside_kitchen_list":
{ Args: Record<PropertyKey, never>; Returns: {
              "checked_on": string,"city": string,"delivers_to": (string)[],"delivery_note": string,"id": string,"name": string,"note": string,"phone": string,"plans": Json,"requests": number,"serves": (string)[],"town": string,"towns": (string)[],"website": string
            }[]
                           },
"owns_vendor":
{ Args: { "p_vendor": string }; Returns: boolean
                           },
"pause_my_order":
{ Args: { "p_order": string }; Returns: number
                           },
"place_order":
{ Args: { "p_address": string,"p_city": string,"p_customer_name": string,"p_gift_email"?: string,"p_gift_from"?: string,"p_gift_message"?: string,"p_notes": string,"p_phone": string,"p_plan": string,"p_starts_on": string }; Returns: string
                           },
"prepare_payouts":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"price_alert_recipients":
{ Args: { "p_kitchens": (string)[] }; Returns: {
              "customer_id": string,"email": string,"kitchen_id": string,"unsubscribe_token": string
            }[]
                           },
"prospect_city_counts":
{ Args: Record<PropertyKey, never>; Returns: {
              "city": string,"services": number
            }[]
                           },
"prospect_emailable":
{ Args: { "p_id": string }; Returns: boolean
                           },
"prospect_unsubscribe":
{ Args: { "p_token": string }; Returns: string
                           },
"queue_permit_reminders":
{ Args: Record<PropertyKey, never>; Returns: {
              "business_name": string,"days_before": number,"owner_email": string,"permit_expires_on": string,"reminder_id": number,"vendor_id": string
            }[]
                           },
"record_decline_refund":
{ Args: { "p_order": string,"p_refund_id": string }; Returns: undefined
                           },
"record_dispute":
{ Args: { "p_amount": number,"p_dispute": string,"p_payment_intent": string }; Returns: boolean
                           },
"record_issue_refund":
{ Args: { "p_issue": string,"p_refund": string }; Returns: undefined
                           },
"record_kitchen_money":
{ Args: { "p_actor": string,"p_amount_cents": number,"p_kind": Database["public"]['Enums']["ledger_kind"],"p_note": string,"p_order": string,"p_stripe_object": string,"p_vendor": string }; Returns: undefined
                           },
"record_payout":
{ Args: { "p_actor": string,"p_amount": number,"p_payout": string,"p_stripe_payout": string }; Returns: undefined
                           },
"record_payout_failed":
{ Args: { "p_failure_code": string,"p_stripe_payout": string }; Returns: boolean
                           },
"record_prospect_check":
{ Args: { "p_found": Json,"p_id": string }; Returns: undefined
                           },
"record_prospect_email":
{ Args: { "p_body": string,"p_id": string,"p_resend_id": string,"p_subject": string,"p_to": string }; Returns: undefined
                           },
"record_referral":
{ Args: { "p_code": string,"p_email": string }; Returns: boolean
                           },
"record_refund":
{ Args: { "p_amount": number,"p_fee_amount": number,"p_fee_refund": string,"p_payment_intent": string,"p_refund": string,"p_refunded_total": number }; Returns: boolean
                           },
"renewal_reminders_due":
{ Args: Record<PropertyKey, never>; Returns: {
              "can_reorder": boolean,"customer_email": string,"kitchen_name": string,"kitchen_slug": string,"last_meal": string,"order_id": string,"plan_id": string,"plan_name": string
            }[]
                           },
"report_issue":
{ Args: { "p_delivery": string,"p_description": string,"p_kind": Database["public"]['Enums']["issue_kind"],"p_photo_path": string }; Returns: string
                           },
"request_outside_kitchen":
{ Args: { "p_id": string }; Returns: number
                           },
"resolve_reconciliation_finding":
{ Args: { "p_finding": string,"p_note": string }; Returns: undefined
                           },
"resume_my_order":
{ Args: { "p_from": string,"p_order": string }; Returns: string
                           },
"review_kitchen":
{ Args: { "p_decision": Database["public"]['Enums']["vendor_status"],"p_note": string,"p_vendor": string }; Returns: undefined
                           },
"review_my_order":
{ Args: { "p_comment": string,"p_on_time": number,"p_order": string,"p_portion": number,"p_taste": number }; Returns: string
                           },
"save_kitchen_contract":
{ Args: { "p_body": string,"p_id"?: string,"p_title": string,"p_vendor": string }; Returns: string
                           },
"save_kitchen_rule_book":
{ Args: { "p_body": string }; Returns: number
                           },
"save_outside_kitchen":
{ Args: { "p_id": string,"p_saved"?: boolean }; Returns: undefined
                           },
"save_plan_template":
{ Args: { "p_id"?: string,"p_kind": Database["public"]['Enums']["plan_kind"],"p_meals": number,"p_name": string,"p_note"?: string,"p_sort_order"?: number,"p_what_is_in_a_meal": string }; Returns: string
                           },
"schedule_meals":
{ Args: { "p_from": string,"p_meals": number,"p_order"?: string,"p_vendor": string }; Returns: {
              "deliver_on": string,"window_end": string,"window_start": string
            }[]
                           },
"send_catering_quote":
{ Args: { "p_delivery_fee_cents": number,"p_food_cents": number,"p_menu": string,"p_request": string,"p_valid_until": string }; Returns: string
                           },
"send_kitchen_contract":
{ Args: { "p_id": string }; Returns: string
                           },
"service_city_list":
{ Args: Record<PropertyKey, never>; Returns: {
              "built_in": boolean,"centre_lat": number,"centre_lng": number,"city": string,"health_authority": string,"label": string,"orders_open": boolean,"region": string
            }[]
                           },
"set_business_mailing_address":
{ Args: { "p_address": string }; Returns: undefined
                           },
"set_cancel_notice":
{ Args: { "p_vendor": string,"p_weeks": number }; Returns: undefined
                           },
"set_city_centre":
{ Args: { "p_city": string,"p_lat": number,"p_lng": number }; Returns: undefined
                           },
"set_city_orders_open":
{ Args: { "p_city": string,"p_open": boolean }; Returns: boolean
                           },
"set_commission_model":
{ Args: { "p_claim_days": number,"p_found_intro_months": number,"p_found_later_bps": number,"p_link_days": number,"p_own_bps": number,"p_own_welcome_credit_cents": number }; Returns: undefined
                           },
"set_community_status":
{ Args: { "p_id": string,"p_notes"?: string,"p_status": string }; Returns: undefined
                           },
"set_credit_rules":
{ Args: { "p_credit_amount_cents": number,"p_credit_days": number,"p_credit_every_cents": number,"p_credit_min_order_cents": number,"p_launch_credit_cents": number }; Returns: undefined
                           },
"set_home_design":
{ Args: { "p_design": string }; Returns: string
                           },
"set_kitchen_test":
{ Args: { "p_test": boolean,"p_vendor": string }; Returns: undefined
                           },
"set_plan_template_active":
{ Args: { "p_active": boolean,"p_id": string }; Returns: undefined
                           },
"set_price_alerts":
{ Args: { "p_consent_text": string,"p_consent_version": string,"p_on": boolean }; Returns: undefined
                           },
"set_prospect_status":
{ Args: { "p_id": string,"p_notes": string,"p_status": string }; Returns: undefined
                           },
"set_referral_rules":
{ Args: { "p_referral_credit_cents": number,"p_referral_monthly_limit": number }; Returns: undefined
                           },
"set_review_hidden":
{ Args: { "p_hidden": boolean,"p_reason": string,"p_review": string }; Returns: undefined
                           },
"set_tiffy_settings":
{ Args: { "p_daily_neurons": number,"p_on": boolean }; Returns: undefined
                           },
"share_kitchen_rule_book":
{ Args: { "p_body": string,"p_vendor": string,"p_version": number }; Returns: string
                           },
"sign_kitchen_contract":
{ Args: { "p_id": string,"p_name": string }; Returns: undefined
                           },
"skip_my_meal":
{ Args: { "p_delivery": string }; Returns: string
                           },
"skip_payout":
{ Args: { "p_note": string,"p_payout": string }; Returns: undefined
                           },
"slugify":
{ Args: { "p_text": string }; Returns: string
                           },
"start_job_run":
{ Args: { "p_job": string }; Returns: number
                           },
"stop_price_alerts":
{ Args: { "p_token": string }; Returns: boolean
                           },
"submit_my_kitchen":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"tiffy_finish":
{ Args: { "p_actual": number,"p_estimate": number,"p_feature": string }; Returns: undefined
                           },
"tiffy_start":
{ Args: { "p_estimate": number,"p_feature": string }; Returns: boolean
                           },
"top_up_meals":
{ Args: { "p_from": string,"p_order": string }; Returns: number
                           },
"usable_credit_for":
{ Args: { "p_commission": number,"p_customer": string,"p_own": boolean,"p_subtotal": number }; Returns: {
              "amount_cents": number,"id": string
            }[]
                           },
"vancouver_today":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"vendor_is_listed":
{ Args: { "v": Omit<Database["public"]['Tables']["vendors"]['Row'], Database["public"]['Tables']["vendors"]['ComputedFields']> }; Returns: boolean
                           },
"vendor_is_live":
{ Args: { "v": Omit<Database["public"]['Tables']["vendors"]['Row'], Database["public"]['Tables']["vendors"]['ComputedFields']> }; Returns: boolean
                           },
"vendor_terms":
{ Args: { "p_vendor": string }; Returns: {
              "commission_bps": number,"commission_is_default": boolean,"first_payout_delay_days": number,"new_kitchen_daily_order_limit": number,"new_kitchen_days": number,"new_kitchen_until": string,"payout_frequency": Database["public"]['Enums']["payout_frequency"],"payout_weekday": number,"protections_are_default": boolean,"reserve_bps": number
            }[]
                           },
"vendor_terms_snapshot":
{ Args: { "p_vendor": string }; Returns: Json
                           },
"waitlist_openings":
{ Args: Record<PropertyKey, never>; Returns: {
              "customer_email": string,"kitchen_name": string,"kitchen_slug": string,"plan_id": string,"plan_name": string,"waitlist_id": string
            }[]
                           },
"waitlist_place_ordered":
{ Args: { "p_place": string }; Returns: boolean
                           },
"week_end":
{ Args: { "p_extra"?: number }; Returns: string
                           },
"withdraw_catering_quote":
{ Args: { "p_quote": string }; Returns: undefined
                           },
"withdraw_kitchen_contract":
{ Args: { "p_id": string }; Returns: undefined
                           }
          }
          Enums: {
            "app_role": "customer"|"vendor"|"admin","contract_status": "draft"|"sent"|"signed"|"withdrawn","customer_source": "kitchen"|"platform","delivery_status": "scheduled"|"skipped"|"out_for_delivery"|"delivered"|"failed"|"cancelled","document_kind": "health_permit"|"foodsafe"|"other","document_status": "pending"|"accepted"|"rejected","issue_kind": "missing"|"late"|"wrong_item"|"quality"|"allergen"|"other","issue_status": "open"|"resolved"|"rejected","job_run_status": "running"|"succeeded"|"failed","ledger_kind": "charge"|"application_fee"|"refund"|"application_fee_refund"|"transfer_reversal"|"dispute"|"dispute_fee"|"adjustment"|"payout","order_status": "pending_payment"|"awaiting_kitchen"|"active"|"paused"|"completed"|"cancelled"|"declined","payout_frequency": "weekly"|"biweekly"|"monthly","payout_status": "draft"|"paid"|"failed"|"skipped","plan_kind": "trial"|"weekly"|"monthly","vendor_status": "draft"|"submitted"|"approved"|"rejected"|"suspended"|"removed"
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
            "app_role": ["customer", "vendor", "admin"],"contract_status": ["draft", "sent", "signed", "withdrawn"],"customer_source": ["kitchen", "platform"],"delivery_status": ["scheduled", "skipped", "out_for_delivery", "delivered", "failed", "cancelled"],"document_kind": ["health_permit", "foodsafe", "other"],"document_status": ["pending", "accepted", "rejected"],"issue_kind": ["missing", "late", "wrong_item", "quality", "allergen", "other"],"issue_status": ["open", "resolved", "rejected"],"job_run_status": ["running", "succeeded", "failed"],"ledger_kind": ["charge", "application_fee", "refund", "application_fee_refund", "transfer_reversal", "dispute", "dispute_fee", "adjustment", "payout"],"order_status": ["pending_payment", "awaiting_kitchen", "active", "paused", "completed", "cancelled", "declined"],"payout_frequency": ["weekly", "biweekly", "monthly"],"payout_status": ["draft", "paid", "failed", "skipped"],"plan_kind": ["trial", "weekly", "monthly"],"vendor_status": ["draft", "submitted", "approved", "rejected", "suspended", "removed"]
          }
        }
} as const
