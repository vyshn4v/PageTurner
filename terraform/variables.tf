variable "supabase_access_token" {
  description = "Supabase Management API personal access token"
  type        = string
  sensitive   = true
}

variable "supabase_project_ref" {
  description = "Unique Supabase project reference ID"
  type        = string
}
