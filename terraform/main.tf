terraform {
  required_version = ">= 1.5.0"
  required_providers {
    supabase = {
      source  = "supabase/supabase"
      version = "~> 1.0"
    }
  }
}

provider "supabase" {
  access_token = var.supabase_access_token
}

# Supabase Storage Bucket for Documents
resource "supabase_storage_bucket" "documents" {
  project_ref        = var.supabase_project_ref
  name               = "documents"
  public             = false
  file_size_limit    = 5242880 # 5 MB in bytes
  allowed_mime_types = [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "text/plain"
  ]
}
