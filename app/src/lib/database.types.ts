export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      app_releases: {
        Row: {
          latest_version: string
          min_version: string
          platform: string
          reason: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          latest_version: string
          min_version: string
          platform: string
          reason?: string | null
          updated_at?: string
        }
        Update: {
          latest_version?: string
          min_version?: string
          platform?: string
          reason?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          actor_label: string
          actor_staff: string | null
          after: Json | null
          at: string
          before: Json | null
          id: number
          reference: string | null
          role_at_time: Database["public"]["Enums"]["staff_role"] | null
          source_ip: unknown
          target: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_label: string
          actor_staff?: string | null
          after?: Json | null
          at?: string
          before?: Json | null
          id?: number
          reference?: string | null
          role_at_time?: Database["public"]["Enums"]["staff_role"] | null
          source_ip?: unknown
          target: string
          user_agent?: string | null
        }
        Update: {
          action?: string
          actor_label?: string
          actor_staff?: string | null
          after?: Json | null
          at?: string
          before?: Json | null
          id?: number
          reference?: string | null
          role_at_time?: Database["public"]["Enums"]["staff_role"] | null
          source_ip?: unknown
          target?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_actor_staff_fkey"
            columns: ["actor_staff"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      charger_models: {
        Row: {
          amps_boost: number | null
          amps_continuous: number | null
          current_type: string
          id: string
          max_kw: number
          min_firmware: string
          model: string
          ocpp_versions: Database["public"]["Enums"]["ocpp_version"][]
          phases: number | null
          proven_on_201: boolean
          setup_method: string
          shares_pool: boolean
          sockets: number
          standards: Database["public"]["Enums"]["connector_standard"][]
          supports_mtls: boolean
          vendor: string
          volts_max: number | null
          volts_min: number | null
        }
        ComputedFields: never
        Insert: {
          amps_boost?: number | null
          amps_continuous?: number | null
          current_type: string
          id?: string
          max_kw: number
          min_firmware: string
          model: string
          ocpp_versions: Database["public"]["Enums"]["ocpp_version"][]
          phases?: number | null
          proven_on_201?: boolean
          setup_method: string
          shares_pool?: boolean
          sockets: number
          standards: Database["public"]["Enums"]["connector_standard"][]
          supports_mtls?: boolean
          vendor: string
          volts_max?: number | null
          volts_min?: number | null
        }
        Update: {
          amps_boost?: number | null
          amps_continuous?: number | null
          current_type?: string
          id?: string
          max_kw?: number
          min_firmware?: string
          model?: string
          ocpp_versions?: Database["public"]["Enums"]["ocpp_version"][]
          phases?: number | null
          proven_on_201?: boolean
          setup_method?: string
          shares_pool?: boolean
          sockets?: number
          standards?: Database["public"]["Enums"]["connector_standard"][]
          supports_mtls?: boolean
          vendor?: string
          volts_max?: number | null
          volts_min?: number | null
        }
        Relationships: []
      }
      chargers: {
        Row: {
          asset_tag: string | null
          commissioning_step: number
          created_at: string
          created_by: string | null
          firmware_reported: string | null
          heartbeat_s: number
          held_at: string | null
          held_by: string | null
          id: string
          meter_sample_s: number
          model_id: string
          ocpp_identity: string
          ocpp_version: Database["public"]["Enums"]["ocpp_version"]
          photo_insitu: string | null
          photo_plate: string | null
          security_profile: number
          serial_plate: string
          serial_reported: string | null
          site_id: string
          state: Database["public"]["Enums"]["charger_state"]
        }
        ComputedFields: never
        Insert: {
          asset_tag?: string | null
          commissioning_step?: number
          created_at?: string
          created_by?: string | null
          firmware_reported?: string | null
          heartbeat_s?: number
          held_at?: string | null
          held_by?: string | null
          id?: string
          meter_sample_s?: number
          model_id: string
          ocpp_identity: string
          ocpp_version?: Database["public"]["Enums"]["ocpp_version"]
          photo_insitu?: string | null
          photo_plate?: string | null
          security_profile?: number
          serial_plate: string
          serial_reported?: string | null
          site_id: string
          state?: Database["public"]["Enums"]["charger_state"]
        }
        Update: {
          asset_tag?: string | null
          commissioning_step?: number
          created_at?: string
          created_by?: string | null
          firmware_reported?: string | null
          heartbeat_s?: number
          held_at?: string | null
          held_by?: string | null
          id?: string
          meter_sample_s?: number
          model_id?: string
          ocpp_identity?: string
          ocpp_version?: Database["public"]["Enums"]["ocpp_version"]
          photo_insitu?: string | null
          photo_plate?: string | null
          security_profile?: number
          serial_plate?: string
          serial_reported?: string | null
          site_id?: string
          state?: Database["public"]["Enums"]["charger_state"]
        }
        Relationships: [
          {
            foreignKeyName: "chargers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chargers_held_by_fkey"
            columns: ["held_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chargers_model_id_fkey"
            columns: ["model_id"]
            isOneToOne: false
            referencedRelation: "charger_models"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chargers_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chargers_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "v_sites_public"
            referencedColumns: ["site_id"]
          },
        ]
      }
      connector_state: {
        Row: {
          as_at: string
          connector_id: string
          error_code: string | null
          op_state: Database["public"]["Enums"]["connector_op_state"]
          power_w: number | null
          received_at: string
          session_id: string | null
        }
        ComputedFields: never
        Insert: {
          as_at: string
          connector_id: string
          error_code?: string | null
          op_state: Database["public"]["Enums"]["connector_op_state"]
          power_w?: number | null
          received_at?: string
          session_id?: string | null
        }
        Update: {
          as_at?: string
          connector_id?: string
          error_code?: string | null
          op_state?: Database["public"]["Enums"]["connector_op_state"]
          power_w?: number | null
          received_at?: string
          session_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "connector_state_connector_id_fkey"
            columns: ["connector_id"]
            isOneToOne: true
            referencedRelation: "connectors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connector_state_connector_id_fkey"
            columns: ["connector_id"]
            isOneToOne: true
            referencedRelation: "v_bay_state"
            referencedColumns: ["connector_id"]
          },
          {
            foreignKeyName: "connector_state_connector_id_fkey"
            columns: ["connector_id"]
            isOneToOne: true
            referencedRelation: "v_connector_state"
            referencedColumns: ["connector_id"]
          },
          {
            foreignKeyName: "connector_state_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connector_state_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "v_bay_state"
            referencedColumns: ["session_id"]
          },
          {
            foreignKeyName: "connector_state_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "v_connector_state"
            referencedColumns: ["session_id"]
          },
        ]
      }
      connector_tariffs: {
        Row: {
          connector_id: string
          during: unknown
          id: string
          tariff_id: string
        }
        ComputedFields: never
        Insert: {
          connector_id: string
          during: unknown
          id?: string
          tariff_id: string
        }
        Update: {
          connector_id?: string
          during?: unknown
          id?: string
          tariff_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "connector_tariffs_connector_id_fkey"
            columns: ["connector_id"]
            isOneToOne: false
            referencedRelation: "connectors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connector_tariffs_connector_id_fkey"
            columns: ["connector_id"]
            isOneToOne: false
            referencedRelation: "v_bay_state"
            referencedColumns: ["connector_id"]
          },
          {
            foreignKeyName: "connector_tariffs_connector_id_fkey"
            columns: ["connector_id"]
            isOneToOne: false
            referencedRelation: "v_connector_state"
            referencedColumns: ["connector_id"]
          },
          {
            foreignKeyName: "connector_tariffs_tariff_id_fkey"
            columns: ["tariff_id"]
            isOneToOne: false
            referencedRelation: "tariffs"
            referencedColumns: ["id"]
          },
        ]
      }
      connectors: {
        Row: {
          bay_id: string
          bay_no: number
          charger_id: string
          format: Database["public"]["Enums"]["connector_format"]
          id: string
          ocpp_connector_id: number
          published: boolean
          published_at: string | null
          published_by: string | null
          rated_kw: number
          requested_by: string | null
          retired_at: string | null
          site_id: string
          standard: Database["public"]["Enums"]["connector_standard"]
          sticker_applied_at: string | null
          sticker_applied_by: string | null
        }
        ComputedFields: never
        Insert: {
          bay_id: string
          bay_no: number
          charger_id: string
          format?: Database["public"]["Enums"]["connector_format"]
          id?: string
          ocpp_connector_id: number
          published?: boolean
          published_at?: string | null
          published_by?: string | null
          rated_kw: number
          requested_by?: string | null
          retired_at?: string | null
          site_id: string
          standard: Database["public"]["Enums"]["connector_standard"]
          sticker_applied_at?: string | null
          sticker_applied_by?: string | null
        }
        Update: {
          bay_id?: string
          bay_no?: number
          charger_id?: string
          format?: Database["public"]["Enums"]["connector_format"]
          id?: string
          ocpp_connector_id?: number
          published?: boolean
          published_at?: string | null
          published_by?: string | null
          rated_kw?: number
          requested_by?: string | null
          retired_at?: string | null
          site_id?: string
          standard?: Database["public"]["Enums"]["connector_standard"]
          sticker_applied_at?: string | null
          sticker_applied_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "connectors_charger_id_site_id_fkey"
            columns: ["charger_id", "site_id"]
            isOneToOne: false
            referencedRelation: "chargers"
            referencedColumns: ["id", "site_id"]
          },
          {
            foreignKeyName: "connectors_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connectors_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connectors_sticker_applied_by_fkey"
            columns: ["sticker_applied_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_favourites: {
        Row: {
          driver_id: string
          saved_at: string
          site_id: string
        }
        ComputedFields: never
        Insert: {
          driver_id: string
          saved_at?: string
          site_id: string
        }
        Update: {
          driver_id?: string
          saved_at?: string
          site_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "driver_favourites_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_favourites_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_favourites_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "v_sites_public"
            referencedColumns: ["site_id"]
          },
        ]
      }
      drivers: {
        Row: {
          auth_uid: string | null
          blocked_by: string | null
          blocked_reason: string | null
          charge_limit_pct: number
          created_at: string
          default_psp: Database["public"]["Enums"]["psp"]
          deleted_at: string | null
          deletion_requested_at: string | null
          email: string | null
          first_name: string | null
          id: string
          joined_on: string | null
          last_name: string | null
          momo_msisdn: string | null
          msisdn: string
          ocpp_id_tag: string
          payment_label: string | null
          state: string
        }
        ComputedFields: never
        Insert: {
          auth_uid?: string | null
          blocked_by?: string | null
          blocked_reason?: string | null
          charge_limit_pct?: number
          created_at?: string
          default_psp?: Database["public"]["Enums"]["psp"]
          deleted_at?: string | null
          deletion_requested_at?: string | null
          email?: string | null
          first_name?: string | null
          id?: string
          joined_on?: string | null
          last_name?: string | null
          momo_msisdn?: string | null
          msisdn: string
          ocpp_id_tag: string
          payment_label?: string | null
          state?: string
        }
        Update: {
          auth_uid?: string | null
          blocked_by?: string | null
          blocked_reason?: string | null
          charge_limit_pct?: number
          created_at?: string
          default_psp?: Database["public"]["Enums"]["psp"]
          deleted_at?: string | null
          deletion_requested_at?: string | null
          email?: string | null
          first_name?: string | null
          id?: string
          joined_on?: string | null
          last_name?: string | null
          momo_msisdn?: string | null
          msisdn?: string
          ocpp_id_tag?: string
          payment_label?: string | null
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "drivers_blocked_by_fkey"
            columns: ["blocked_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      faults: {
        Row: {
          acked_at: string | null
          acked_by: string | null
          charger_id: string | null
          cleared_at: string | null
          cleared_by: string | null
          close_note: string | null
          connector_ids: string[]
          id: string
          inference: string | null
          reference: string
          session_id: string | null
          severity: Database["public"]["Enums"]["fault_severity"]
          since: string
          site_id: string | null
          state: Database["public"]["Enums"]["fault_state"]
          summary: string
          vendor_code: string | null
        }
        ComputedFields: never
        Insert: {
          acked_at?: string | null
          acked_by?: string | null
          charger_id?: string | null
          cleared_at?: string | null
          cleared_by?: string | null
          close_note?: string | null
          connector_ids?: string[]
          id?: string
          inference?: string | null
          reference: string
          session_id?: string | null
          severity: Database["public"]["Enums"]["fault_severity"]
          since: string
          site_id?: string | null
          state?: Database["public"]["Enums"]["fault_state"]
          summary: string
          vendor_code?: string | null
        }
        Update: {
          acked_at?: string | null
          acked_by?: string | null
          charger_id?: string | null
          cleared_at?: string | null
          cleared_by?: string | null
          close_note?: string | null
          connector_ids?: string[]
          id?: string
          inference?: string | null
          reference?: string
          session_id?: string | null
          severity?: Database["public"]["Enums"]["fault_severity"]
          since?: string
          site_id?: string | null
          state?: Database["public"]["Enums"]["fault_state"]
          summary?: string
          vendor_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "faults_acked_by_fkey"
            columns: ["acked_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faults_charger_id_fkey"
            columns: ["charger_id"]
            isOneToOne: false
            referencedRelation: "chargers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faults_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faults_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "v_bay_state"
            referencedColumns: ["session_id"]
          },
          {
            foreignKeyName: "faults_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "v_connector_state"
            referencedColumns: ["session_id"]
          },
          {
            foreignKeyName: "faults_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faults_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "v_sites_public"
            referencedColumns: ["site_id"]
          },
        ]
      }
      gateway_status: {
        Row: {
          disagreement_notes: string[]
          disagreements: number
          gateway: string | null
          id: boolean
          last_reconcile_at: string | null
          last_seen_at: string | null
          mirror_dropped: number
          mirror_written: number
          note: string | null
          sessions_closed: number
          sessions_created: number
          transactions_seen: number
        }
        ComputedFields: never
        Insert: {
          disagreement_notes?: string[]
          disagreements?: number
          gateway?: string | null
          id?: boolean
          last_reconcile_at?: string | null
          last_seen_at?: string | null
          mirror_dropped?: number
          mirror_written?: number
          note?: string | null
          sessions_closed?: number
          sessions_created?: number
          transactions_seen?: number
        }
        Update: {
          disagreement_notes?: string[]
          disagreements?: number
          gateway?: string | null
          id?: boolean
          last_reconcile_at?: string | null
          last_seen_at?: string | null
          mirror_dropped?: number
          mirror_written?: number
          note?: string | null
          sessions_closed?: number
          sessions_created?: number
          transactions_seen?: number
        }
        Relationships: []
      }
      meter_values: {
        Row: {
          current_a: number | null
          energy_wh: number | null
          power_w: number | null
          raw: NonNullable<Json>
          received_at: string
          session_id: string
          soc: number | null
          taken_at: string
          temp_c: number | null
          voltage_v: number | null
        }
        ComputedFields: never
        Insert: {
          current_a?: number | null
          energy_wh?: number | null
          power_w?: number | null
          raw?: NonNullable<Json>
          received_at?: string
          session_id: string
          soc?: number | null
          taken_at: string
          temp_c?: number | null
          voltage_v?: number | null
        }
        Update: {
          current_a?: number | null
          energy_wh?: number | null
          power_w?: number | null
          raw?: NonNullable<Json>
          received_at?: string
          session_id?: string
          soc?: number | null
          taken_at?: string
          temp_c?: number | null
          voltage_v?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "meter_values_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meter_values_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "v_bay_state"
            referencedColumns: ["session_id"]
          },
          {
            foreignKeyName: "meter_values_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "v_connector_state"
            referencedColumns: ["session_id"]
          },
        ]
      }
      meter_values_2026_08: {
        Row: {
          current_a: number | null
          energy_wh: number | null
          power_w: number | null
          raw: NonNullable<Json>
          received_at: string
          session_id: string
          soc: number | null
          taken_at: string
          temp_c: number | null
          voltage_v: number | null
        }
        ComputedFields: never
        Insert: {
          current_a?: number | null
          energy_wh?: number | null
          power_w?: number | null
          raw?: NonNullable<Json>
          received_at?: string
          session_id: string
          soc?: number | null
          taken_at: string
          temp_c?: number | null
          voltage_v?: number | null
        }
        Update: {
          current_a?: number | null
          energy_wh?: number | null
          power_w?: number | null
          raw?: NonNullable<Json>
          received_at?: string
          session_id?: string
          soc?: number | null
          taken_at?: string
          temp_c?: number | null
          voltage_v?: number | null
        }
        Relationships: []
      }
      meter_values_2026_09: {
        Row: {
          current_a: number | null
          energy_wh: number | null
          power_w: number | null
          raw: NonNullable<Json>
          received_at: string
          session_id: string
          soc: number | null
          taken_at: string
          temp_c: number | null
          voltage_v: number | null
        }
        ComputedFields: never
        Insert: {
          current_a?: number | null
          energy_wh?: number | null
          power_w?: number | null
          raw?: NonNullable<Json>
          received_at?: string
          session_id: string
          soc?: number | null
          taken_at: string
          temp_c?: number | null
          voltage_v?: number | null
        }
        Update: {
          current_a?: number | null
          energy_wh?: number | null
          power_w?: number | null
          raw?: NonNullable<Json>
          received_at?: string
          session_id?: string
          soc?: number | null
          taken_at?: string
          temp_c?: number | null
          voltage_v?: number | null
        }
        Relationships: []
      }
      meter_values_2026_10: {
        Row: {
          current_a: number | null
          energy_wh: number | null
          power_w: number | null
          raw: NonNullable<Json>
          received_at: string
          session_id: string
          soc: number | null
          taken_at: string
          temp_c: number | null
          voltage_v: number | null
        }
        ComputedFields: never
        Insert: {
          current_a?: number | null
          energy_wh?: number | null
          power_w?: number | null
          raw?: NonNullable<Json>
          received_at?: string
          session_id: string
          soc?: number | null
          taken_at: string
          temp_c?: number | null
          voltage_v?: number | null
        }
        Update: {
          current_a?: number | null
          energy_wh?: number | null
          power_w?: number | null
          raw?: NonNullable<Json>
          received_at?: string
          session_id?: string
          soc?: number | null
          taken_at?: string
          temp_c?: number | null
          voltage_v?: number | null
        }
        Relationships: []
      }
      meter_values_2026_11: {
        Row: {
          current_a: number | null
          energy_wh: number | null
          power_w: number | null
          raw: NonNullable<Json>
          received_at: string
          session_id: string
          soc: number | null
          taken_at: string
          temp_c: number | null
          voltage_v: number | null
        }
        ComputedFields: never
        Insert: {
          current_a?: number | null
          energy_wh?: number | null
          power_w?: number | null
          raw?: NonNullable<Json>
          received_at?: string
          session_id: string
          soc?: number | null
          taken_at: string
          temp_c?: number | null
          voltage_v?: number | null
        }
        Update: {
          current_a?: number | null
          energy_wh?: number | null
          power_w?: number | null
          raw?: NonNullable<Json>
          received_at?: string
          session_id?: string
          soc?: number | null
          taken_at?: string
          temp_c?: number | null
          voltage_v?: number | null
        }
        Relationships: []
      }
      meter_values_2026_12: {
        Row: {
          current_a: number | null
          energy_wh: number | null
          power_w: number | null
          raw: NonNullable<Json>
          received_at: string
          session_id: string
          soc: number | null
          taken_at: string
          temp_c: number | null
          voltage_v: number | null
        }
        ComputedFields: never
        Insert: {
          current_a?: number | null
          energy_wh?: number | null
          power_w?: number | null
          raw?: NonNullable<Json>
          received_at?: string
          session_id: string
          soc?: number | null
          taken_at: string
          temp_c?: number | null
          voltage_v?: number | null
        }
        Update: {
          current_a?: number | null
          energy_wh?: number | null
          power_w?: number | null
          raw?: NonNullable<Json>
          received_at?: string
          session_id?: string
          soc?: number | null
          taken_at?: string
          temp_c?: number | null
          voltage_v?: number | null
        }
        Relationships: []
      }
      meter_values_2027_01: {
        Row: {
          current_a: number | null
          energy_wh: number | null
          power_w: number | null
          raw: NonNullable<Json>
          received_at: string
          session_id: string
          soc: number | null
          taken_at: string
          temp_c: number | null
          voltage_v: number | null
        }
        ComputedFields: never
        Insert: {
          current_a?: number | null
          energy_wh?: number | null
          power_w?: number | null
          raw?: NonNullable<Json>
          received_at?: string
          session_id: string
          soc?: number | null
          taken_at: string
          temp_c?: number | null
          voltage_v?: number | null
        }
        Update: {
          current_a?: number | null
          energy_wh?: number | null
          power_w?: number | null
          raw?: NonNullable<Json>
          received_at?: string
          session_id?: string
          soc?: number | null
          taken_at?: string
          temp_c?: number | null
          voltage_v?: number | null
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          driver_id: string
          id: string
          kind: Database["public"]["Enums"]["notice_kind"]
          read_at: string | null
          session_id: string | null
          site_id: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          driver_id: string
          id?: string
          kind: Database["public"]["Enums"]["notice_kind"]
          read_at?: string | null
          session_id?: string | null
          site_id?: string | null
          title: string
        }
        Update: {
          body?: string
          created_at?: string
          driver_id?: string
          id?: string
          kind?: Database["public"]["Enums"]["notice_kind"]
          read_at?: string | null
          session_id?: string | null
          site_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "v_bay_state"
            referencedColumns: ["session_id"]
          },
          {
            foreignKeyName: "notifications_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "v_connector_state"
            referencedColumns: ["session_id"]
          },
          {
            foreignKeyName: "notifications_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "v_sites_public"
            referencedColumns: ["site_id"]
          },
        ]
      }
      roles: {
        Row: {
          credit_limit: number | null
          key: Database["public"]["Enums"]["staff_role"]
          label: string
          rank: number
          refund_limit: number | null
        }
        ComputedFields: never
        Insert: {
          credit_limit?: number | null
          key: Database["public"]["Enums"]["staff_role"]
          label: string
          rank: number
          refund_limit?: number | null
        }
        Update: {
          credit_limit?: number | null
          key?: Database["public"]["Enums"]["staff_role"]
          label?: string
          rank?: number
          refund_limit?: number | null
        }
        Relationships: []
      }
      session_charges: {
        Row: {
          computed_at: string
          currency: string
          energy_amount: number
          energy_kwh: number
          host_share_amount: number
          host_share_rate: number
          idle_accrued_min: number
          idle_amount: number
          idle_min: number
          session_fee: number
          session_id: string
          tariff_id: string
          total: number
        }
        ComputedFields: never
        Insert: {
          computed_at?: string
          currency?: string
          energy_amount: number
          energy_kwh: number
          host_share_amount?: number
          host_share_rate?: number
          idle_accrued_min?: number
          idle_amount?: number
          idle_min?: number
          session_fee: number
          session_id: string
          tariff_id: string
          total: number
        }
        Update: {
          computed_at?: string
          currency?: string
          energy_amount?: number
          energy_kwh?: number
          host_share_amount?: number
          host_share_rate?: number
          idle_accrued_min?: number
          idle_amount?: number
          idle_min?: number
          session_fee?: number
          session_id?: string
          tariff_id?: string
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "session_charges_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: true
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_charges_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: true
            referencedRelation: "v_bay_state"
            referencedColumns: ["session_id"]
          },
          {
            foreignKeyName: "session_charges_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: true
            referencedRelation: "v_connector_state"
            referencedColumns: ["session_id"]
          },
          {
            foreignKeyName: "session_charges_tariff_id_fkey"
            columns: ["tariff_id"]
            isOneToOne: false
            referencedRelation: "tariffs"
            referencedColumns: ["id"]
          },
        ]
      }
      sessions: {
        Row: {
          charger_id: string
          close_reason: string | null
          closed_by_staff: string | null
          connector_id: string
          created_at: string
          draw_stopped_at: string | null
          driver_id: string | null
          during: unknown
          ended_at: string | null
          energy_wh: number | null
          id: string
          id_tag: string | null
          idle_accrued_seconds: number
          idle_seconds: number
          is_test: boolean
          last_meter_at: string | null
          meter_start_wh: number
          meter_stop_wh: number | null
          ocpp_transaction_id: number | null
          reconstructed: boolean
          reference: string
          site_id: string
          soc_end: number | null
          soc_start: number | null
          started_at: string
          started_received_at: string
          state: Database["public"]["Enums"]["session_state"]
          stop_reason: string | null
          tariff_id: string
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          charger_id: string
          close_reason?: string | null
          closed_by_staff?: string | null
          connector_id: string
          created_at?: string
          draw_stopped_at?: string | null
          driver_id?: string | null
          during?: never
          ended_at?: string | null
          energy_wh?: never
          id?: string
          id_tag?: string | null
          idle_accrued_seconds?: number
          idle_seconds?: number
          is_test?: boolean
          last_meter_at?: string | null
          meter_start_wh: number
          meter_stop_wh?: number | null
          ocpp_transaction_id?: number | null
          reconstructed?: boolean
          reference: string
          site_id: string
          soc_end?: number | null
          soc_start?: number | null
          started_at: string
          started_received_at?: string
          state?: Database["public"]["Enums"]["session_state"]
          stop_reason?: string | null
          tariff_id: string
          vehicle_id?: string | null
        }
        Update: {
          charger_id?: string
          close_reason?: string | null
          closed_by_staff?: string | null
          connector_id?: string
          created_at?: string
          draw_stopped_at?: string | null
          driver_id?: string | null
          during?: never
          ended_at?: string | null
          energy_wh?: never
          id?: string
          id_tag?: string | null
          idle_accrued_seconds?: number
          idle_seconds?: number
          is_test?: boolean
          last_meter_at?: string | null
          meter_start_wh?: number
          meter_stop_wh?: number | null
          ocpp_transaction_id?: number | null
          reconstructed?: boolean
          reference?: string
          site_id?: string
          soc_end?: number | null
          soc_start?: number | null
          started_at?: string
          started_received_at?: string
          state?: Database["public"]["Enums"]["session_state"]
          stop_reason?: string | null
          tariff_id?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sessions_charger_id_fkey"
            columns: ["charger_id"]
            isOneToOne: false
            referencedRelation: "chargers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_closed_by_staff_fkey"
            columns: ["closed_by_staff"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_connector_id_fkey"
            columns: ["connector_id"]
            isOneToOne: false
            referencedRelation: "connectors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_connector_id_fkey"
            columns: ["connector_id"]
            isOneToOne: false
            referencedRelation: "v_bay_state"
            referencedColumns: ["connector_id"]
          },
          {
            foreignKeyName: "sessions_connector_id_fkey"
            columns: ["connector_id"]
            isOneToOne: false
            referencedRelation: "v_connector_state"
            referencedColumns: ["connector_id"]
          },
          {
            foreignKeyName: "sessions_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "v_sites_public"
            referencedColumns: ["site_id"]
          },
          {
            foreignKeyName: "sessions_tariff_id_fkey"
            columns: ["tariff_id"]
            isOneToOne: false
            referencedRelation: "tariffs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      sites: {
        Row: {
          area: string
          closes: string | null
          code: string
          created_at: string
          host_name: string | null
          host_share: number
          id: string
          lat: number | null
          live_since: string | null
          lon: number | null
          name: string
          open_24h: boolean
          opens: string | null
          power_ceiling_kw: number
          power_source: string
          state: string
        }
        ComputedFields: never
        Insert: {
          area: string
          closes?: string | null
          code: string
          created_at?: string
          host_name?: string | null
          host_share?: number
          id?: string
          lat?: number | null
          live_since?: string | null
          lon?: number | null
          name: string
          open_24h?: boolean
          opens?: string | null
          power_ceiling_kw: number
          power_source?: string
          state?: string
        }
        Update: {
          area?: string
          closes?: string | null
          code?: string
          created_at?: string
          host_name?: string | null
          host_share?: number
          id?: string
          lat?: number | null
          live_since?: string | null
          lon?: number | null
          name?: string
          open_24h?: boolean
          opens?: string | null
          power_ceiling_kw?: number
          power_source?: string
          state?: string
        }
        Relationships: []
      }
      staff: {
        Row: {
          all_sites: boolean
          auth_uid: string | null
          created_at: string
          email: string | null
          id: string
          invited_by: string | null
          last_seen_at: string | null
          msisdn: string
          name: string
          role: Database["public"]["Enums"]["staff_role"]
          role_changed_reason: string | null
          state: string
        }
        ComputedFields: never
        Insert: {
          all_sites?: boolean
          auth_uid?: string | null
          created_at?: string
          email?: string | null
          id?: string
          invited_by?: string | null
          last_seen_at?: string | null
          msisdn: string
          name: string
          role: Database["public"]["Enums"]["staff_role"]
          role_changed_reason?: string | null
          state?: string
        }
        Update: {
          all_sites?: boolean
          auth_uid?: string | null
          created_at?: string
          email?: string | null
          id?: string
          invited_by?: string | null
          last_seen_at?: string | null
          msisdn?: string
          name?: string
          role?: Database["public"]["Enums"]["staff_role"]
          role_changed_reason?: string | null
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_role_fkey"
            columns: ["role"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["key"]
          },
        ]
      }
      staff_sites: {
        Row: {
          site_id: string
          staff_id: string
        }
        ComputedFields: never
        Insert: {
          site_id: string
          staff_id: string
        }
        Update: {
          site_id?: string
          staff_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_sites_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_sites_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "v_sites_public"
            referencedColumns: ["site_id"]
          },
          {
            foreignKeyName: "staff_sites_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      tariffs: {
        Row: {
          approved_by: string | null
          created_at: string
          created_from: string | null
          currency: string
          effective_from: string | null
          effective_to: string | null
          energy_per_kwh: number
          id: string
          idle_cap: number | null
          idle_grace_min: number
          idle_per_min: number
          name: string
          published_at: string | null
          published_by: string | null
          session_fee: number
          state: string
        }
        ComputedFields: never
        Insert: {
          approved_by?: string | null
          created_at?: string
          created_from?: string | null
          currency?: string
          effective_from?: string | null
          effective_to?: string | null
          energy_per_kwh: number
          id?: string
          idle_cap?: number | null
          idle_grace_min?: number
          idle_per_min?: number
          name: string
          published_at?: string | null
          published_by?: string | null
          session_fee?: number
          state?: string
        }
        Update: {
          approved_by?: string | null
          created_at?: string
          created_from?: string | null
          currency?: string
          effective_from?: string | null
          effective_to?: string | null
          energy_per_kwh?: number
          id?: string
          idle_cap?: number | null
          idle_grace_min?: number
          idle_per_min?: number
          name?: string
          published_at?: string | null
          published_by?: string | null
          session_fee?: number
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "tariffs_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tariffs_created_from_fkey"
            columns: ["created_from"]
            isOneToOne: false
            referencedRelation: "tariffs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tariffs_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_catalogue: {
        Row: {
          id: string
          km_per_kwh: number
          make: string
          model: string
          standard: Database["public"]["Enums"]["connector_standard"]
          usable_kwh: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          km_per_kwh: number
          make: string
          model: string
          standard: Database["public"]["Enums"]["connector_standard"]
          usable_kwh: number
        }
        Update: {
          id?: string
          km_per_kwh?: number
          make?: string
          model?: string
          standard?: Database["public"]["Enums"]["connector_standard"]
          usable_kwh?: number
        }
        Relationships: []
      }
      vehicles: {
        Row: {
          catalogue_id: string | null
          created_at: string
          driver_id: string
          id: string
          is_default: boolean
          km_per_kwh: number
          make: string
          model: string
          nickname: string | null
          plate: string | null
          standard: Database["public"]["Enums"]["connector_standard"]
          usable_kwh: number
        }
        ComputedFields: never
        Insert: {
          catalogue_id?: string | null
          created_at?: string
          driver_id: string
          id?: string
          is_default?: boolean
          km_per_kwh: number
          make: string
          model: string
          nickname?: string | null
          plate?: string | null
          standard: Database["public"]["Enums"]["connector_standard"]
          usable_kwh: number
        }
        Update: {
          catalogue_id?: string | null
          created_at?: string
          driver_id?: string
          id?: string
          is_default?: boolean
          km_per_kwh?: number
          make?: string
          model?: string
          nickname?: string | null
          plate?: string | null
          standard?: Database["public"]["Enums"]["connector_standard"]
          usable_kwh?: number
        }
        Relationships: [
          {
            foreignKeyName: "vehicles_catalogue_id_fkey"
            columns: ["catalogue_id"]
            isOneToOne: false
            referencedRelation: "vehicle_catalogue"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicles_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
        ]
      }
      wallet_movements: {
        Row: {
          amount_in: number
          amount_out: number
          balance_after: number
          id: number
          kind: Database["public"]["Enums"]["movement_kind"]
          memo: string | null
          occurred_at: string
          session_id: string | null
          staff_id: string | null
          wallet_id: string
        }
        ComputedFields: never
        Insert: {
          amount_in?: number
          amount_out?: number
          balance_after: number
          id?: number
          kind: Database["public"]["Enums"]["movement_kind"]
          memo?: string | null
          occurred_at?: string
          session_id?: string | null
          staff_id?: string | null
          wallet_id: string
        }
        Update: {
          amount_in?: number
          amount_out?: number
          balance_after?: number
          id?: number
          kind?: Database["public"]["Enums"]["movement_kind"]
          memo?: string | null
          occurred_at?: string
          session_id?: string | null
          staff_id?: string | null
          wallet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallet_movements_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_movements_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "v_bay_state"
            referencedColumns: ["session_id"]
          },
          {
            foreignKeyName: "wallet_movements_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "v_connector_state"
            referencedColumns: ["session_id"]
          },
          {
            foreignKeyName: "wallet_movements_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_movements_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "v_wallet_proof"
            referencedColumns: ["wallet_id"]
          },
          {
            foreignKeyName: "wallet_movements_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "wallets"
            referencedColumns: ["id"]
          },
        ]
      }
      wallets: {
        Row: {
          balance: number
          driver_id: string
          id: string
          overdraft_floor: number
          reserved: number
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          driver_id: string
          id?: string
          overdraft_floor?: number
          reserved?: number
          state?: string
          updated_at?: string
        }
        Update: {
          balance?: number
          driver_id?: string
          id?: string
          overdraft_floor?: number
          reserved?: number
          state?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallets_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: true
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      host_sessions: {
        Row: {
          bay_id: string | null
          ended_at: string | null
          energy_amount: number | null
          host_share_amount: number | null
          host_share_rate: number | null
          kwh: number | null
          reference: string | null
          started_at: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_bay_state: {
        Row: {
          as_at: string | null
          bay_id: string | null
          bay_no: number | null
          connector_id: string | null
          power_w: number | null
          public_state: string | null
          rated_kw: number | null
          session_id: string | null
          site_id: string | null
          standard: Database["public"]["Enums"]["connector_standard"] | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_bays_public: {
        Row: {
          bay_id: string | null
          bay_no: number | null
          public_state: string | null
          rated_kw: number | null
          site_code: string | null
          site_name: string | null
          standard: Database["public"]["Enums"]["connector_standard"] | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_connector_state: {
        Row: {
          as_at: string | null
          bay_id: string | null
          bay_no: number | null
          connector_id: string | null
          power_w: number | null
          public_state: string | null
          rated_kw: number | null
          session_id: string | null
          site_id: string | null
          standard: Database["public"]["Enums"]["connector_standard"] | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_driver_month: {
        Row: {
          amount: number | null
          driver_id: string | null
          idle_amount: number | null
          kwh: number | null
          month: string | null
          sessions: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "sessions_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
        ]
      }
      v_finance_estate: {
        Row: {
          bay_id: string | null
          bay_no: number | null
          host_name: string | null
          host_share: number | null
          published: boolean | null
          published_at: string | null
          rated_kw: number | null
          retired_at: string | null
          site_code: string | null
          site_name: string | null
          standard: Database["public"]["Enums"]["connector_standard"] | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_gateway_health: {
        Row: {
          disagreement_notes: string[] | null
          disagreements: number | null
          gateway: string | null
          last_seen_at: string | null
          mirror_dropped: number | null
          mirror_written: number | null
          seconds_since: number | null
          sessions_closed: number | null
          sessions_created: number | null
          state: string | null
          transactions_seen: number | null
        }
        ComputedFields: never
        Insert: {
          disagreement_notes?: string[] | null
          disagreements?: number | null
          gateway?: string | null
          last_seen_at?: string | null
          mirror_dropped?: number | null
          mirror_written?: number | null
          seconds_since?: never
          sessions_closed?: number | null
          sessions_created?: number | null
          state?: never
          transactions_seen?: number | null
        }
        Update: {
          disagreement_notes?: string[] | null
          disagreements?: number | null
          gateway?: string | null
          last_seen_at?: string | null
          mirror_dropped?: number | null
          mirror_written?: number | null
          seconds_since?: never
          sessions_closed?: number | null
          sessions_created?: number | null
          state?: never
          transactions_seen?: number | null
        }
        Relationships: []
      }
      v_host_bays: {
        Row: {
          bay_id: string | null
          bay_no: number | null
          public_state: string | null
          rated_kw: number | null
          standard: Database["public"]["Enums"]["connector_standard"] | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_host_revenue: {
        Row: {
          day: string | null
          energy_amount: number | null
          host_share_amount: number | null
          kwh: number | null
          sessions: number | null
          site_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "sessions_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "v_sites_public"
            referencedColumns: ["site_id"]
          },
        ]
      }
      v_session_charge_lines: {
        Row: {
          amount: number | null
          kind: string | null
          line_no: number | null
          quantity: number | null
          session_id: string | null
          unit: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_session_live: {
        Row: {
          as_at: string | null
          delivered_wh: number | null
          energy_amount: number | null
          energy_kwh: number | null
          idle_accrued_min: number | null
          idle_amount: number | null
          idle_min: number | null
          power_w: number | null
          reference: string | null
          register_wh: number | null
          session_fee: number | null
          session_id: string | null
          soc: number | null
          stale: boolean | null
          started_at: string | null
          state: Database["public"]["Enums"]["session_state"] | null
          stop_requested_at: string | null
          tariff_id: string | null
          total: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "sessions_tariff_id_fkey"
            columns: ["tariff_id"]
            isOneToOne: false
            referencedRelation: "tariffs"
            referencedColumns: ["id"]
          },
        ]
      }
      v_site_availability: {
        Row: {
          free: number | null
          in_use: number | null
          kw_now: number | null
          site_id: string | null
          total: number | null
          unavailable: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_sites_public: {
        Row: {
          area: string | null
          closes: string | null
          code: string | null
          lat: number | null
          lon: number | null
          name: string | null
          open_24h: boolean | null
          opens: string | null
          power_ceiling_kw: number | null
          site_id: string | null
        }
        ComputedFields: never
        Insert: {
          area?: string | null
          closes?: string | null
          code?: string | null
          lat?: number | null
          lon?: number | null
          name?: string | null
          open_24h?: boolean | null
          opens?: string | null
          power_ceiling_kw?: number | null
          site_id?: string | null
        }
        Update: {
          area?: string | null
          closes?: string | null
          code?: string | null
          lat?: number | null
          lon?: number | null
          name?: string | null
          open_24h?: boolean | null
          opens?: string | null
          power_ceiling_kw?: number | null
          site_id?: string | null
        }
        Relationships: []
      }
      v_wallet_proof: {
        Row: {
          balance: number | null
          drift: number | null
          driver_id: string | null
          last_movement: string | null
          movements: number | null
          reconstructed: number | null
          wallet_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "wallets_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: true
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
        ]
      }
      v_wallet_reconstructed: {
        Row: {
          last_movement: string | null
          movements: number | null
          reconstructed: number | null
          wallet_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "wallet_movements_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "v_wallet_proof"
            referencedColumns: ["wallet_id"]
          },
          {
            foreignKeyName: "wallet_movements_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "wallets"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      add_meter_partition: { Args: { p_month: string }; Returns: string }
      auth_driver_id: { Args: Record<PropertyKey, never>; Returns: string }
      auth_role: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["staff_role"]
      }
      auth_sites: { Args: Record<PropertyKey, never>; Returns: string[] }
      auth_staff_id: { Args: Record<PropertyKey, never>; Returns: string }
      authorise_charge: {
        Args: { p_bay_id?: string; p_id_tag: string }
        Returns: Json
      }
      close_session_manually: {
        Args: { p_reason: string; p_session: string }
        Returns: string
      }
      compute_session_charges: {
        Args: { p_session: string }
        Returns: undefined
      }
      credit_wallet: {
        Args: { p_amount: number; p_driver: string; p_memo: string }
        Returns: number
      }
      may_move_money: {
        Args: { p_role: Database["public"]["Enums"]["staff_role"] }
        Returns: boolean
      }
      money_limit: {
        Args: {
          p_kind: string
          p_role: Database["public"]["Enums"]["staff_role"]
        }
        Returns: number
      }
      refund_session: {
        Args: { p_amount: number; p_memo: string; p_session: string }
        Returns: number
      }
      require_staff: {
        Args: Record<PropertyKey, never>
        Returns: {
          all_sites: boolean
          auth_uid: string | null
          created_at: string
          email: string | null
          id: string
          invited_by: string | null
          last_seen_at: string | null
          msisdn: string
          name: string
          role: Database["public"]["Enums"]["staff_role"]
          role_changed_reason: string | null
          state: string
        }
        SetofOptions: {
          from: "*"
          to: "staff"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      shim_bay_state: {
        Args: {
          p_as_at: string
          p_charge_point: string
          p_connector: number
          p_error: string
          p_state: string
        }
        Returns: Json
      }
      shim_heartbeat: {
        Args: {
          p_closed?: number
          p_created?: number
          p_disagreements?: number
          p_gateway: string
          p_mirror_dropped?: number
          p_mirror_written?: number
          p_note?: string
          p_notes?: string[]
          p_transactions?: number
        }
        Returns: undefined
      }
      shim_session_upsert: {
        Args: {
          p_charge_point: string
          p_connector: number
          p_ended_at?: string
          p_id_tag: string
          p_meter_start_wh: number
          p_meter_stop_wh?: number
          p_started_at: string
          p_stop_reason?: string
          p_transaction_id: number
        }
        Returns: Json
      }
    }
    Enums: {
      charger_state:
        | "draft"
        | "commissioning"
        | "live"
        | "suspended"
        | "retired"
      connector_format: "socket" | "cable"
      connector_op_state:
        | "Available"
        | "Preparing"
        | "Charging"
        | "SuspendedEV"
        | "SuspendedEVSE"
        | "Finishing"
        | "Reserved"
        | "Unavailable"
        | "Faulted"
      connector_standard: "CCS2" | "CHAdeMO" | "Type2"
      fault_severity: "critical" | "major" | "minor"
      fault_state: "open" | "ack" | "cleared" | "closed"
      movement_kind:
        | "topup"
        | "charge"
        | "refund"
        | "credit"
        | "reversal"
        | "adjustment"
      notice_kind: "charge" | "money" | "estate" | "account"
      ocpp_version: "1.6J" | "2.0.1"
      psp: "mtn_momo" | "telecel_cash" | "at_money" | "card"
      session_state:
        | "starting"
        | "charging"
        | "suspended"
        | "finishing"
        | "closed"
        | "aborted"
      staff_role:
        | "technician"
        | "operator"
        | "operations"
        | "finance"
        | "host"
        | "owner"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      charger_state: ["draft", "commissioning", "live", "suspended", "retired"],
      connector_format: ["socket", "cable"],
      connector_op_state: [
        "Available",
        "Preparing",
        "Charging",
        "SuspendedEV",
        "SuspendedEVSE",
        "Finishing",
        "Reserved",
        "Unavailable",
        "Faulted",
      ],
      connector_standard: ["CCS2", "CHAdeMO", "Type2"],
      fault_severity: ["critical", "major", "minor"],
      fault_state: ["open", "ack", "cleared", "closed"],
      movement_kind: [
        "topup",
        "charge",
        "refund",
        "credit",
        "reversal",
        "adjustment",
      ],
      notice_kind: ["charge", "money", "estate", "account"],
      ocpp_version: ["1.6J", "2.0.1"],
      psp: ["mtn_momo", "telecel_cash", "at_money", "card"],
      session_state: [
        "starting",
        "charging",
        "suspended",
        "finishing",
        "closed",
        "aborted",
      ],
      staff_role: [
        "technician",
        "operator",
        "operations",
        "finance",
        "host",
        "owner",
      ],
    },
  },
} as const

