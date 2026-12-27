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
      comments: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          id: string
          moderated_at: string | null
          moderation_categories: string[]
          moderation_model: string | null
          moderation_provider: string | null
          moderation_reason: string | null
          moderation_ruleset_version: string | null
          moderation_score: number | null
          moderation_status: string
          parent_comment_id: string | null
          post_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          id?: string
          moderated_at?: string | null
          moderation_categories?: string[]
          moderation_model?: string | null
          moderation_provider?: string | null
          moderation_reason?: string | null
          moderation_ruleset_version?: string | null
          moderation_score?: number | null
          moderation_status?: string
          parent_comment_id?: string | null
          post_id: string
          updated_at?: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          id?: string
          moderated_at?: string | null
          moderation_categories?: string[]
          moderation_model?: string | null
          moderation_provider?: string | null
          moderation_reason?: string | null
          moderation_ruleset_version?: string | null
          moderation_score?: number | null
          moderation_status?: string
          parent_comment_id?: string | null
          post_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_parent_comment_id_fkey"
            columns: ["parent_comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      community_groups: {
        Row: {
          category: string
          cover_image_path: string | null
          created_at: string
          description: string
          id: string
          name: string
          owner_id: string | null
          updated_at: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          cover_image_path?: string | null
          created_at?: string
          description?: string
          id?: string
          name: string
          owner_id?: string | null
          updated_at?: string
          visibility?: string
        }
        Update: {
          category?: string
          cover_image_path?: string | null
          created_at?: string
          description?: string
          id?: string
          name?: string
          owner_id?: string | null
          updated_at?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_groups_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      connections: {
        Row: {
          created_at: string
          id: string
          recipient_id: string
          requester_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          recipient_id: string
          requester_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          recipient_id?: string
          requester_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "connections_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connections_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_members: {
        Row: {
          conversation_id: string
          joined_at: string
          last_read_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          joined_at?: string
          last_read_at?: string | null
          user_id: string
        }
        Update: {
          conversation_id?: string
          joined_at?: string
          last_read_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_members_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_group: boolean
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_group?: boolean
          title?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_group?: boolean
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_members: {
        Row: {
          group_id: string
          joined_at: string
          role: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          group_id: string
          joined_at?: string
          role?: string
          status?: string
          user_id: string
        }
        Update: {
          group_id?: string
          joined_at?: string
          role?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "community_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      interests: {
        Row: {
          category: string
          created_at: string
          id: string
          name: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          id?: string
          name: string
          slug: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          name?: string
          slug?: string
        }
        Relationships: []
      }
      discovery_collections: {
        Row: { created_at: string; description: string; id: string; name: string; updated_at: string; user_id: string; visibility: string }
        Insert: { created_at?: string; description?: string; id?: string; name: string; updated_at?: string; user_id: string; visibility?: string }
        Update: { created_at?: string; description?: string; id?: string; name?: string; updated_at?: string; user_id?: string; visibility?: string }
        Relationships: [{ foreignKeyName: "discovery_collections_user_id_fkey"; columns: ["user_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] }]
      }
      discovery_collection_items: {
        Row: { collection_id: string; created_at: string; id: string; member_place_id: string }
        Insert: { collection_id: string; created_at?: string; id?: string; member_place_id: string }
        Update: { collection_id?: string; created_at?: string; id?: string; member_place_id?: string }
        Relationships: [
          { foreignKeyName: "discovery_collection_items_collection_id_fkey"; columns: ["collection_id"]; isOneToOne: false; referencedRelation: "discovery_collections"; referencedColumns: ["id"] },
          { foreignKeyName: "discovery_collection_items_member_place_id_fkey"; columns: ["member_place_id"]; isOneToOne: false; referencedRelation: "member_places"; referencedColumns: ["id"] }
        ]
      }
      member_places: {
        Row: {
          category: string
          created_at: string
          description: string
          id: string
          kind: string
          location_label: string | null
          place_id: string | null
          place_name: string
          updated_at: string
          user_id: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          description?: string
          id?: string
          kind: string
          location_label?: string | null
          place_id?: string | null
          place_name: string
          updated_at?: string
          user_id: string
          visibility?: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string
          id?: string
          kind?: string
          location_label?: string | null
          place_id?: string | null
          place_name?: string
          updated_at?: string
          user_id?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_places_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_places_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          attachment_path: string | null
          body: string
          conversation_id: string
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          id: string
          sender_id: string | null
        }
        ComputedFields: never
        Insert: {
          attachment_path?: string | null
          body?: string
          conversation_id: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          sender_id?: string | null
        }
        Update: {
          attachment_path?: string | null
          body?: string
          conversation_id?: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          sender_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          actor_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string | null
          id: string
          payload: NonNullable<Json>
          read_at: string | null
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          payload?: NonNullable<Json>
          read_at?: string | null
          type: string
          user_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          payload?: NonNullable<Json>
          read_at?: string | null
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      places: {
        Row: {
          category: string
          city: string | null
          country_code: string | null
          cover_image_path: string | null
          created_at: string
          description: string
          id: string
          is_published: boolean
          latitude: number | null
          longitude: number | null
          name: string
          region: string | null
          slug: string
          updated_at: string
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          category: string
          city?: string | null
          country_code?: string | null
          cover_image_path?: string | null
          created_at?: string
          description?: string
          id?: string
          is_published?: boolean
          latitude?: number | null
          longitude?: number | null
          name: string
          region?: string | null
          slug: string
          updated_at?: string
          website_url?: string | null
        }
        Update: {
          category?: string
          city?: string | null
          country_code?: string | null
          cover_image_path?: string | null
          created_at?: string
          description?: string
          id?: string
          is_published?: boolean
          latitude?: number | null
          longitude?: number | null
          name?: string
          region?: string | null
          slug?: string
          updated_at?: string
          website_url?: string | null
        }
        Relationships: []
      }
      post_impressions: {
        Row: {
          post_id: string
          viewed_at: string
          viewer_id: string
        }
        ComputedFields: never
        Insert: {
          post_id: string
          viewed_at?: string
          viewer_id: string
        }
        Update: {
          post_id?: string
          viewed_at?: string
          viewer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_impressions_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_media: {
        Row: {
          alt_text: string | null
          bucket_id: string
          created_at: string
          id: string
          media_type: string
          object_path: string
          post_id: string
          sort_order: number
          uploader_id: string | null
        }
        ComputedFields: never
        Insert: {
          alt_text?: string | null
          bucket_id?: string
          created_at?: string
          id?: string
          media_type: string
          object_path: string
          post_id: string
          sort_order?: number
          uploader_id?: string | null
        }
        Update: {
          alt_text?: string | null
          bucket_id?: string
          created_at?: string
          id?: string
          media_type?: string
          object_path?: string
          post_id?: string
          sort_order?: number
          uploader_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "post_media_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_media_uploader_id_fkey"
            columns: ["uploader_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      post_reactions: {
        Row: {
          created_at: string
          post_id: string
          reaction: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          post_id: string
          reaction?: string
          user_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          reaction?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_reactions_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          author_id: string | null
          body: string
          category: string
          client_request_id: string | null
          created_at: string
          group_id: string | null
          id: string
          moderated_at: string | null
          moderation_categories: string[]
          moderation_model: string | null
          moderation_provider: string | null
          moderation_reason: string | null
          moderation_ruleset_version: string | null
          moderation_score: number | null
          moderation_status: string
          place_id: string | null
          updated_at: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body?: string
          category?: string
          client_request_id?: string | null
          created_at?: string
          group_id?: string | null
          id?: string
          moderated_at?: string | null
          moderation_categories?: string[]
          moderation_model?: string | null
          moderation_provider?: string | null
          moderation_reason?: string | null
          moderation_ruleset_version?: string | null
          moderation_score?: number | null
          moderation_status?: string
          place_id?: string | null
          updated_at?: string
          visibility?: string
        }
        Update: {
          author_id?: string | null
          body?: string
          category?: string
          client_request_id?: string | null
          created_at?: string
          group_id?: string | null
          id?: string
          moderated_at?: string | null
          moderation_categories?: string[]
          moderation_model?: string | null
          moderation_provider?: string | null
          moderation_reason?: string | null
          moderation_ruleset_version?: string | null
          moderation_score?: number | null
          moderation_status?: string
          place_id?: string | null
          updated_at?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "community_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_interests: {
        Row: {
          created_at: string
          interest_id: string
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          interest_id: string
          profile_id: string
        }
        Update: {
          created_at?: string
          interest_id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_interests_interest_id_fkey"
            columns: ["interest_id"]
            isOneToOne: false
            referencedRelation: "interests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_interests_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_featured_discoveries: {
        Row: {
          created_at: string
          id: string
          member_place_id: string
          position: number
          post_id: string
          profile_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          member_place_id: string
          position: number
          post_id: string
          profile_id: string
        }
        Update: {
          created_at?: string
          id?: string
          member_place_id?: string
          position?: number
          post_id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_featured_discoveries_member_place_id_fkey"
            columns: ["member_place_id"]
            isOneToOne: false
            referencedRelation: "member_places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_featured_discoveries_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_featured_discoveries_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_follows: {
        Row: {
          actor_id: string
          created_at: string
          profile_id: string
        }
        Insert: {
          actor_id: string
          created_at?: string
          profile_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_follows_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_follows_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_impressions: {
        Row: {
          created_at: string
          profile_id: string
          viewed_on: string
          viewer_id: string
        }
        Insert: {
          created_at?: string
          profile_id: string
          viewed_on?: string
          viewer_id: string
        }
        Update: {
          created_at?: string
          profile_id?: string
          viewed_on?: string
          viewer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_impressions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_impressions_viewer_id_fkey"
            columns: ["viewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_likes: {
        Row: {
          actor_id: string
          created_at: string
          profile_id: string
        }
        Insert: {
          actor_id: string
          created_at?: string
          profile_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_likes_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_likes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_path: string | null
          bio: string
          city: string | null
          country_code: string | null
          cover_path: string | null
          created_at: string
          display_name: string
          id: string
          is_discoverable: boolean
          profile_visibility: string
          updated_at: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_path?: string | null
          bio?: string
          city?: string | null
          country_code?: string | null
          cover_path?: string | null
          created_at?: string
          display_name?: string
          id: string
          is_discoverable?: boolean
          profile_visibility?: string
          updated_at?: string
          username?: string | null
        }
        Update: {
          avatar_path?: string | null
          bio?: string
          city?: string | null
          country_code?: string | null
          cover_path?: string | null
          created_at?: string
          display_name?: string
          id?: string
          is_discoverable?: boolean
          profile_visibility?: string
          updated_at?: string
          username?: string | null
        }
        Relationships: []
      }
      reports: {
        Row: {
          assigned_moderator_id: string | null
          category: string | null
          closed_at: string | null
          comment_id: string | null
          created_at: string
          details: string
          id: string
          moderator_note: string | null
          post_id: string | null
          reason: string
          reported_user_id: string | null
          reporter_id: string | null
          request_id: string | null
          resolution_code: string | null
          reviewed_at: string | null
          status: string
          target_id: string | null
          target_type: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_moderator_id?: string | null
          category?: string | null
          closed_at?: string | null
          comment_id?: string | null
          created_at?: string
          details?: string
          id?: string
          moderator_note?: string | null
          post_id?: string | null
          reason: string
          reported_user_id?: string | null
          reporter_id?: string | null
          request_id?: string | null
          resolution_code?: string | null
          reviewed_at?: string | null
          status?: string
          target_id?: string | null
          target_type?: string | null
          updated_at?: string
        }
        Update: {
          assigned_moderator_id?: string | null
          category?: string | null
          closed_at?: string | null
          comment_id?: string | null
          created_at?: string
          details?: string
          id?: string
          moderator_note?: string | null
          post_id?: string | null
          reason?: string
          reported_user_id?: string | null
          reporter_id?: string | null
          request_id?: string | null
          resolution_code?: string | null
          reviewed_at?: string | null
          status?: string
          target_id?: string | null
          target_type?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reported_user_id_fkey"
            columns: ["reported_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      resource_guardian_ledger: {
        Row: {
          bucket_id: string
          consecutive_unreferenced_scans: number
          created_at: string
          deleted_at: string | null
          first_seen_unreferenced_at: string
          id: string
          last_checked_at: string
          last_error: string | null
          last_run_id: string | null
          last_seen_unreferenced_at: string
          object_created_at: string | null
          object_etag: string | null
          object_path: string
          object_size: number | null
          quarantine_reason: string
          quarantined_at: string
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bucket_id: string
          consecutive_unreferenced_scans?: number
          created_at?: string
          deleted_at?: string | null
          first_seen_unreferenced_at?: string
          id?: string
          last_checked_at?: string
          last_error?: string | null
          last_run_id?: string | null
          last_seen_unreferenced_at?: string
          object_created_at?: string | null
          object_etag?: string | null
          object_path: string
          object_size?: number | null
          quarantine_reason?: string
          quarantined_at?: string
          state?: string
          updated_at?: string
        }
        Update: {
          bucket_id?: string
          consecutive_unreferenced_scans?: number
          created_at?: string
          deleted_at?: string | null
          first_seen_unreferenced_at?: string
          id?: string
          last_checked_at?: string
          last_error?: string | null
          last_run_id?: string | null
          last_seen_unreferenced_at?: string
          object_created_at?: string | null
          object_etag?: string | null
          object_path?: string
          object_size?: number | null
          quarantine_reason?: string
          quarantined_at?: string
          state?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "resource_guardian_ledger_last_run_id_fkey"
            columns: ["last_run_id"]
            isOneToOne: false
            referencedRelation: "resource_guardian_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      resource_guardian_runs: {
        Row: {
          completed_at: string | null
          deleted_objects: number
          dry_run: boolean
          error_summary: string | null
          id: string
          protected_objects: number
          quarantined_objects: number
          referenced_objects: number
          scanned_objects: number
          started_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          deleted_objects?: number
          dry_run?: boolean
          error_summary?: string | null
          id?: string
          protected_objects?: number
          quarantined_objects?: number
          referenced_objects?: number
          scanned_objects?: number
          started_at?: string
          status?: string
        }
        Update: {
          completed_at?: string | null
          deleted_objects?: number
          dry_run?: boolean
          error_summary?: string | null
          id?: string
          protected_objects?: number
          quarantined_objects?: number
          referenced_objects?: number
          scanned_objects?: number
          started_at?: string
          status?: string
        }
        Relationships: []
      }
      saved_places: {
        Row: {
          created_at: string
          place_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          place_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          place_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_places_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_places_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_account_controls: {
        Row: {
          control_type: "mute" | "restrict"
          created_at: string
          owner_id: string
          target_display_name: string | null
          target_id: string
          target_username: string | null
        }
        ComputedFields: never
        Insert: {
          control_type: "mute" | "restrict"
          created_at?: string
          owner_id: string
          target_display_name?: string | null
          target_id: string
          target_username?: string | null
        }
        Update: {
          control_type?: "mute" | "restrict"
          created_at?: string
          owner_id?: string
          target_display_name?: string | null
          target_id?: string
          target_username?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_account_controls_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_account_controls_target_id_fkey"
            columns: ["target_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
          target_display_name: string | null
          target_username: string | null
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
          target_display_name?: string | null
          target_username?: string | null
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
          target_display_name?: string | null
          target_username?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_blocks_blocked_id_fkey"
            columns: ["blocked_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_blocks_blocker_id_fkey"
            columns: ["blocker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_view_featured_discovery_media: {
        Args: { _object_path: string }
        Returns: boolean
      }
      can_view_discovery_profile: {
        Args: { _profile_id: string }
        Returns: boolean
      }
      create_visit_invitation: {
        Args: { _recipient_id: string; _direction: string; _custom_direction: string; _interests: string[]; _custom_interest: string; _sender_note: string }
        Returns: string
      }
      respond_to_visit_invitation: {
        Args: { _invitation_id: string; _response: string; _response_note: string }
        Returns: string
      }
      get_my_visit_invitations: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string; sender_id: string; recipient_id: string; direction: string; custom_direction: string; interests: string[];
          custom_interest: string; reciprocal_answer: string | null; sender_note: string; status: string;
          response_note: string; responded_at: string | null; created_at: string; sender_name: string;
          recipient_name: string; sender_username: string | null; recipient_username: string | null
        }[]
      }
      get_profile_social_summary: {
        Args: { _profile_id: string }
        Returns: {
          like_count: number
          follower_count: number
          impression_count: number
          viewer_liked: boolean
          viewer_follows: boolean
        }[]
      }
      record_profile_impression: {
        Args: { _profile_id: string }
        Returns: undefined
      }
      save_profile_featured_discoveries: {
        Args: { _items: Json }
        Returns: undefined
      }
      request_connection: {
        Args: { _recipient_id: string }
        Returns: {
          id: string
          requester_id: string
          recipient_id: string
          status: string
          created_at: string
          updated_at: string
        }
      }
      respond_to_connection: {
        Args: { _connection_id: string; _status: string }
        Returns: {
          id: string
          requester_id: string
          recipient_id: string
          status: string
          created_at: string
          updated_at: string
        }
      }
      get_comment_moderation_count: {
        Args: { _actor_id: string; _since: string }
        Returns: number
      }
      get_my_post_impression_counts: {
        Args: { _post_ids: string[] }
        Returns: {
          impression_count: number
          post_id: string
        }[]
      }
      get_post_impression_counts: {
        Args: { _post_ids: string[] }
        Returns: {
          impression_count: number
          post_id: string
        }[]
      }
      get_post_moderation_count: {
        Args: { _actor_id: string; _since: string }
        Returns: number
      }
      get_my_report_cases: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          target_type: string
          category: string
          status: string
          created_at: string
          closed_at: string | null
          can_appeal: boolean
          appeal_status: string | null
        }[]
      }
      get_my_report_moderator_permissions: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      has_report_moderator_permission: {
        Args: { _permission: string }
        Returns: boolean
      }
      get_visitme_admin_audit: {
        Args: Record<PropertyKey, never>
        Returns: {
          action: string
          actor_id: string
          created_at: string
          details: Json
          id: string
          reason: string
          target_user_id: string
        }[]
      }
      is_visitme_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_visitme_admin_target: {
        Args: { _target_user_id: string }
        Returns: boolean
      }
      link_comment_moderation_event: {
        Args: { _comment_id: string; _event_id: string }
        Returns: boolean
      }
      link_post_moderation_event: {
        Args: { _event_id: string; _post_id: string }
        Returns: undefined
      }
      record_comment_moderation_event: {
        Args: {
          _actor_id: string
          _categories: string[]
          _decision: string
          _model: string
          _post_id: string
          _provider: string
          _reason: string
          _ruleset_version: string
          _score: number
        }
        Returns: string
      }
      record_post_impression: { Args: { _post_id: string }; Returns: undefined }
      record_post_moderation_event: {
        Args: {
          _actor_id: string
          _categories: string[]
          _decision: string
          _model: string
          _provider: string
          _reason: string
          _ruleset_version: string
          _score: number
        }
        Returns: string
      }
      record_visitme_admin_audit: {
        Args: {
          _action: string
          _actor_id: string
          _details?: Json
          _reason: string
          _target_user_id: string
        }
        Returns: string
      }
      release_visitme_storage_ownership: {
        Args: { _target_user_id: string }
        Returns: number
      }
      set_visitme_suspension: {
        Args: {
          _actor_id: string
          _duration: string
          _reason: string
          _target_user_id: string
        }
        Returns: string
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
    Enums: {},
  },
} as const
