# __generated__ by OpenTofu
# Please review these resources and move them into your main configuration files.

# __generated__ by OpenTofu from "a0d7d6f8e790676c9b0579f057cb527e/5c82e1f1d5598da769f93894dc43d2b7808312b6"
resource "cloudflare_workers_custom_domain" "seller_books_marisstella_app_5c82e1f1" {
  account_id       = "a0d7d6f8e790676c9b0579f057cb527e"
  enabled          = true
  hostname         = "seller-books.marisstella.app"
  previews_enabled = false
  service          = "seller-books"
  zone_id          = "d80eab23317aeac52c143f3e2fc92e58"
  zone_name        = "marisstella.app"
}

# __generated__ by OpenTofu from "a0d7d6f8e790676c9b0579f057cb527e/d28c24238ac032775744d66fbd8b0517cdd04c27"
resource "cloudflare_workers_custom_domain" "payapps_marisstella_app_d28c2423" {
  account_id       = "a0d7d6f8e790676c9b0579f057cb527e"
  enabled          = true
  hostname         = "payapps.marisstella.app"
  previews_enabled = false
  service          = "payapps"
  zone_id          = "d80eab23317aeac52c143f3e2fc92e58"
  zone_name        = "marisstella.app"
}

# __generated__ by OpenTofu from "a0d7d6f8e790676c9b0579f057cb527e/aaba04cac74d437c9001bd3f6668133a"
resource "cloudflare_web_analytics_site" "site_aaba04ca" {
  account_id   = "a0d7d6f8e790676c9b0579f057cb527e"
  auto_install = true
  enabled      = null
  host         = null
  lite         = null
  zone_tag     = "d80eab23317aeac52c143f3e2fc92e58"
}

# __generated__ by OpenTofu from "d80eab23317aeac52c143f3e2fc92e58/c7c666ff799c311a744ee809c978c0a1"
resource "cloudflare_dns_record" "txt_marisstella_app_c7c666ff" {
  comment                 = null
  content                 = "\"google-site-verification=q3a811dxRH5H38c5o5Ze0f1U0khNrifw53A7XNE9Jbk\""
  data                    = null
  include_shadow_metadata = false
  name                    = "marisstella.app"
  priority                = null
  private_routing         = null
  proxied                 = false
  settings = {
    flatten_cname = null
    ipv4_only     = null
    ipv6_only     = null
  }
  tags    = []
  ttl     = 3600
  type    = "TXT"
  zone_id = "d80eab23317aeac52c143f3e2fc92e58"
}

# __generated__ by OpenTofu from "a0d7d6f8e790676c9b0579f057cb527e/d936e02b6f3fea8994ec782343053b4b051a9999"
resource "cloudflare_workers_custom_domain" "cmmc_marisstella_app_d936e02b" {
  account_id       = "a0d7d6f8e790676c9b0579f057cb527e"
  enabled          = true
  hostname         = "cmmc.marisstella.app"
  previews_enabled = false
  service          = "cmmc-workspace"
  zone_id          = "d80eab23317aeac52c143f3e2fc92e58"
  zone_name        = "marisstella.app"
}

# __generated__ by OpenTofu from "d80eab23317aeac52c143f3e2fc92e58/c49f2f5bca933f4da22e46761ae8c425"
resource "cloudflare_dns_record" "mx_cf_bounce_marisstella_app_c49f2f5b" {
  comment                 = null
  content                 = "route3.mx.cloudflare.net"
  data                    = null
  include_shadow_metadata = false
  name                    = "cf-bounce.marisstella.app"
  priority                = 43
  private_routing         = null
  proxied                 = false
  settings = {
    flatten_cname = null
    ipv4_only     = null
    ipv6_only     = null
  }
  tags    = []
  ttl     = 1
  type    = "MX"
  zone_id = "d80eab23317aeac52c143f3e2fc92e58"
}

# __generated__ by OpenTofu from "a0d7d6f8e790676c9b0579f057cb527e/grant-autopilot-files/default"
resource "cloudflare_r2_bucket" "grant_autopilot_files" {
  account_id    = "a0d7d6f8e790676c9b0579f057cb527e"
  jurisdiction  = "default"
  location      = "WNAM"
  name          = "grant-autopilot-files"
  storage_class = "Standard"
}

# __generated__ by OpenTofu from "a0d7d6f8e790676c9b0579f057cb527e/99b5ab17-5d6e-44cf-a260-b62768b7fb67"
resource "cloudflare_d1_database" "grant_autopilot_demo" {
  account_id            = "a0d7d6f8e790676c9b0579f057cb527e"
  fields                = null
  jurisdiction          = null
  name                  = "grant-autopilot-demo"
  primary_location_hint = null
  read_replication = {
    mode = "disabled"
  }
}

# __generated__ by OpenTofu from "a0d7d6f8e790676c9b0579f057cb527e/c932a471adb12fcdd5e6a434d6e9b17afab46100"
resource "cloudflare_workers_custom_domain" "jobshop_quote_marisstella_app_c932a471" {
  account_id       = "a0d7d6f8e790676c9b0579f057cb527e"
  enabled          = true
  hostname         = "jobshop-quote.marisstella.app"
  previews_enabled = false
  service          = "jobshop-quote"
  zone_id          = "d80eab23317aeac52c143f3e2fc92e58"
  zone_name        = "marisstella.app"
}

# __generated__ by OpenTofu from "a0d7d6f8e790676c9b0579f057cb527e/payapps-files/default"
resource "cloudflare_r2_bucket" "payapps_files" {
  account_id    = "a0d7d6f8e790676c9b0579f057cb527e"
  jurisdiction  = "default"
  location      = "ENAM"
  name          = "payapps-files"
  storage_class = "Standard"
}

# __generated__ by OpenTofu from "a0d7d6f8e790676c9b0579f057cb527e/5027b7cf-33d6-40ba-919b-9aa020287cb0"
resource "cloudflare_d1_database" "jobshop_quote" {
  account_id            = "a0d7d6f8e790676c9b0579f057cb527e"
  fields                = null
  jurisdiction          = null
  name                  = "jobshop-quote"
  primary_location_hint = null
  read_replication = {
    mode = "disabled"
  }
}

# __generated__ by OpenTofu from "d80eab23317aeac52c143f3e2fc92e58/2bb522448a78d09e5b067d610a73ac5c"
resource "cloudflare_dns_record" "mx_cf_bounce_marisstella_app_2bb52244" {
  comment                 = null
  content                 = "route1.mx.cloudflare.net"
  data                    = null
  include_shadow_metadata = false
  name                    = "cf-bounce.marisstella.app"
  priority                = 93
  private_routing         = null
  proxied                 = false
  settings = {
    flatten_cname = null
    ipv4_only     = null
    ipv6_only     = null
  }
  tags    = []
  ttl     = 1
  type    = "MX"
  zone_id = "d80eab23317aeac52c143f3e2fc92e58"
}

# __generated__ by OpenTofu from "a0d7d6f8e790676c9b0579f057cb527e/adbb0cdd337cdd54246e1cb0ea3075f498186cd8"
resource "cloudflare_workers_custom_domain" "grants_demo_marisstella_app_adbb0cdd" {
  account_id       = "a0d7d6f8e790676c9b0579f057cb527e"
  enabled          = true
  hostname         = "grants-demo.marisstella.app"
  previews_enabled = false
  service          = "grant-autopilot-demo"
  zone_id          = "d80eab23317aeac52c143f3e2fc92e58"
  zone_name        = "marisstella.app"
}

# __generated__ by OpenTofu from "d80eab23317aeac52c143f3e2fc92e58"
resource "cloudflare_zone" "zone" {
  account = {
    id = "a0d7d6f8e790676c9b0579f057cb527e"
  }
  name                = "marisstella.app"
  paused              = false
  type                = "full"
  vanity_name_servers = []
}

# __generated__ by OpenTofu from "d80eab23317aeac52c143f3e2fc92e58/6c5c0659a1066c0cedd52af9cb4d0191"
resource "cloudflare_dns_record" "cname_426dffc02c90da0650cb4a4abddf9173_www_marisstella_app_6c5c0659" {
  comment                 = "ACM validation for the AWS site (cutover 2026-12-05)"
  content                 = "_9a6d2e06434c5a211d37f3e4d494dde5.wzccmgtwzk.acm-validations.aws"
  data                    = null
  include_shadow_metadata = false
  name                    = "_426dffc02c90da0650cb4a4abddf9173.www.marisstella.app"
  priority                = null
  private_routing         = null
  proxied                 = false
  settings = {
    flatten_cname = false
    ipv4_only     = false
    ipv6_only     = false
  }
  tags    = []
  ttl     = 300
  type    = "CNAME"
  zone_id = "d80eab23317aeac52c143f3e2fc92e58"
}

# __generated__ by OpenTofu from "a0d7d6f8e790676c9b0579f057cb527e/grant-autopilot-demo-files/default"
resource "cloudflare_r2_bucket" "grant_autopilot_demo_files" {
  account_id    = "a0d7d6f8e790676c9b0579f057cb527e"
  jurisdiction  = "default"
  location      = "ENAM"
  name          = "grant-autopilot-demo-files"
  storage_class = "Standard"
}

# __generated__ by OpenTofu from "d80eab23317aeac52c143f3e2fc92e58/8fcd226fa0da8a3233132713081a5459"
resource "cloudflare_dns_record" "cname_rsend_marisstella_app_8fcd226f" {
  comment                 = null
  content                 = "rsend.forge.rmta.net"
  data                    = null
  include_shadow_metadata = false
  name                    = "rsend.marisstella.app"
  priority                = null
  private_routing         = null
  proxied                 = false
  settings = {
    flatten_cname = false
    ipv4_only     = false
    ipv6_only     = false
  }
  tags    = []
  ttl     = 3600
  type    = "CNAME"
  zone_id = "d80eab23317aeac52c143f3e2fc92e58"
}

# __generated__ by OpenTofu from "d80eab23317aeac52c143f3e2fc92e58/e6f42f8ffb1f2f7bb51a3cc0b107acc6"
resource "cloudflare_dns_record" "txt_dmarc_marisstella_app_e6f42f8f" {
  comment                 = null
  content                 = "\"v=DMARC1; p=reject;\""
  data                    = null
  include_shadow_metadata = false
  name                    = "_dmarc.marisstella.app"
  priority                = null
  private_routing         = null
  proxied                 = false
  settings = {
    flatten_cname = null
    ipv4_only     = null
    ipv6_only     = null
  }
  tags    = []
  ttl     = 1
  type    = "TXT"
  zone_id = "d80eab23317aeac52c143f3e2fc92e58"
}

# __generated__ by OpenTofu from "a0d7d6f8e790676c9b0579f057cb527e/c4aa430f-7054-4a99-999c-d1e7a11c3c96"
resource "cloudflare_d1_database" "seller_books" {
  account_id            = "a0d7d6f8e790676c9b0579f057cb527e"
  fields                = null
  jurisdiction          = null
  name                  = "seller-books"
  primary_location_hint = null
  read_replication = {
    mode = "disabled"
  }
}

# __generated__ by OpenTofu from "d80eab23317aeac52c143f3e2fc92e58/4e72586cdfd2a990479a9267bb18b237"
resource "cloudflare_dns_record" "mx_cf_bounce_marisstella_app_4e72586c" {
  comment                 = null
  content                 = "route2.mx.cloudflare.net"
  data                    = null
  include_shadow_metadata = false
  name                    = "cf-bounce.marisstella.app"
  priority                = 50
  private_routing         = null
  proxied                 = false
  settings = {
    flatten_cname = null
    ipv4_only     = null
    ipv6_only     = null
  }
  tags    = []
  ttl     = 1
  type    = "MX"
  zone_id = "d80eab23317aeac52c143f3e2fc92e58"
}

# __generated__ by OpenTofu from "d80eab23317aeac52c143f3e2fc92e58/e212470c2d04303887898c82e1ba6718"
resource "cloudflare_dns_record" "cname_cf007047dcf9a92ac00d6245b706cfd4_marisstella_app_e212470c" {
  comment                 = "ACM validation for the AWS site (cutover 2026-12-05)"
  content                 = "_057a66c39bf412cdcf55aea61faf6980.wzccmgtwzk.acm-validations.aws"
  data                    = null
  include_shadow_metadata = false
  name                    = "_cf007047dcf9a92ac00d6245b706cfd4.marisstella.app"
  priority                = null
  private_routing         = null
  proxied                 = false
  settings = {
    flatten_cname = false
    ipv4_only     = false
    ipv6_only     = false
  }
  tags    = []
  ttl     = 300
  type    = "CNAME"
  zone_id = "d80eab23317aeac52c143f3e2fc92e58"
}

# __generated__ by OpenTofu from "a0d7d6f8e790676c9b0579f057cb527e/ed5f3cca-4ef6-470b-bc6f-81aab7b5523d"
resource "cloudflare_d1_database" "payapps" {
  account_id            = "a0d7d6f8e790676c9b0579f057cb527e"
  fields                = null
  jurisdiction          = null
  name                  = "payapps"
  primary_location_hint = null
  read_replication = {
    mode = "disabled"
  }
}

# __generated__ by OpenTofu from "d80eab23317aeac52c143f3e2fc92e58/90839e4d62df177e8a82069d1d0df035"
resource "cloudflare_dns_record" "txt_cf_bounce_marisstella_app_90839e4d" {
  comment                 = null
  content                 = "\"v=spf1 include:_spf.mx.cloudflare.net ~all\""
  data                    = null
  include_shadow_metadata = false
  name                    = "cf-bounce.marisstella.app"
  priority                = null
  private_routing         = null
  proxied                 = false
  settings = {
    flatten_cname = null
    ipv4_only     = null
    ipv6_only     = null
  }
  tags    = []
  ttl     = 1
  type    = "TXT"
  zone_id = "d80eab23317aeac52c143f3e2fc92e58"
}

# __generated__ by OpenTofu from "a0d7d6f8e790676c9b0579f057cb527e/jobshop-quote-files/default"
resource "cloudflare_r2_bucket" "jobshop_quote_files" {
  account_id    = "a0d7d6f8e790676c9b0579f057cb527e"
  jurisdiction  = "default"
  location      = "ENAM"
  name          = "jobshop-quote-files"
  storage_class = "Standard"
}

# __generated__ by OpenTofu from "d80eab23317aeac52c143f3e2fc92e58"
resource "cloudflare_email_routing_catch_all" "zone" {
  actions = [
    {
      type  = "drop"
      value = null
    },
  ]
  enabled = false
  matchers = [
    {
      type = "all"
    },
  ]
  name             = ""
  owner_worker_tag = null
  source           = "api"
  zone_id          = "d80eab23317aeac52c143f3e2fc92e58"
}

# __generated__ by OpenTofu from "d80eab23317aeac52c143f3e2fc92e58/9fa419e94bf29b64eea6f90ee1a12107"
resource "cloudflare_dns_record" "cname_send_marisstella_app_9fa419e9" {
  comment                 = null
  content                 = "send.forge.rmta.net"
  data                    = null
  include_shadow_metadata = false
  name                    = "send.marisstella.app"
  priority                = null
  private_routing         = null
  proxied                 = false
  settings = {
    flatten_cname = false
    ipv4_only     = false
    ipv6_only     = false
  }
  tags    = []
  ttl     = 3600
  type    = "CNAME"
  zone_id = "d80eab23317aeac52c143f3e2fc92e58"
}

# __generated__ by OpenTofu from "a0d7d6f8e790676c9b0579f057cb527e/cmmc-workspace-files/default"
resource "cloudflare_r2_bucket" "cmmc_workspace_files" {
  account_id    = "a0d7d6f8e790676c9b0579f057cb527e"
  jurisdiction  = "default"
  location      = "ENAM"
  name          = "cmmc-workspace-files"
  storage_class = "Standard"
}

# __generated__ by OpenTofu from "a0d7d6f8e790676c9b0579f057cb527e/e55601b2-2956-4cad-ae0f-10eed551b991"
resource "cloudflare_d1_database" "cmmc_workspace" {
  account_id            = "a0d7d6f8e790676c9b0579f057cb527e"
  fields                = null
  jurisdiction          = null
  name                  = "cmmc-workspace"
  primary_location_hint = null
  read_replication = {
    mode = "disabled"
  }
}

# __generated__ by OpenTofu from "a0d7d6f8e790676c9b0579f057cb527e/5a59f067-3e77-46ba-ac2d-d6c763323983"
resource "cloudflare_d1_database" "marisstella_mail" {
  account_id            = "a0d7d6f8e790676c9b0579f057cb527e"
  fields                = null
  jurisdiction          = null
  name                  = "marisstella-mail"
  primary_location_hint = null
  read_replication = {
    mode = "disabled"
  }
}

# __generated__ by OpenTofu from "d80eab23317aeac52c143f3e2fc92e58/5451cd451ae742d7e299fcb8c76e63f7"
resource "cloudflare_dns_record" "txt_resend_domainkey_marisstella_app_5451cd45" {
  comment                 = null
  content                 = "\"p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQCxNuqERk/ENjNqfwZNf6Ic/+jLGbMLrXtfVbinHVqY6xd+/j2Fy8iCcenY4lzNayfXsy4zpmRufdxpDQwIFy1+FZbfbPYIPvxch3/9oS7W9+ch5o+i1pjL+qgYhgMC0e5/vnakOvBKayUKgJvc0H6iguAAVBkY4eeHhcKpjxhSVwIDAQAB\""
  data                    = null
  include_shadow_metadata = false
  name                    = "resend._domainkey.marisstella.app"
  priority                = null
  private_routing         = null
  proxied                 = false
  settings = {
    flatten_cname = null
    ipv4_only     = null
    ipv6_only     = null
  }
  tags    = []
  ttl     = 3600
  type    = "TXT"
  zone_id = "d80eab23317aeac52c143f3e2fc92e58"
}

# __generated__ by OpenTofu from "d80eab23317aeac52c143f3e2fc92e58/2599d819fc6cf225d446edd88dce8037"
resource "cloudflare_dns_record" "cname_348e4aa98966a0b60544804a2988a0f7_grants_marisstella_app_2599d819" {
  comment                 = "ACM validation for the AWS site (cutover 2026-12-05)"
  content                 = "_6d40cd71d3abb3d71631726f1a4d7fdc.wzccmgtwzk.acm-validations.aws"
  data                    = null
  include_shadow_metadata = false
  name                    = "_348e4aa98966a0b60544804a2988a0f7.grants.marisstella.app"
  priority                = null
  private_routing         = null
  proxied                 = false
  settings = {
    flatten_cname = false
    ipv4_only     = false
    ipv6_only     = false
  }
  tags    = []
  ttl     = 300
  type    = "CNAME"
  zone_id = "d80eab23317aeac52c143f3e2fc92e58"
}

# __generated__ by OpenTofu from "d80eab23317aeac52c143f3e2fc92e58"
resource "cloudflare_email_routing_settings" "zone" {
  support_subaddress = false
  zone_id            = "d80eab23317aeac52c143f3e2fc92e58"
}

# __generated__ by OpenTofu from "d80eab23317aeac52c143f3e2fc92e58/2e287c4af72bc499d3a6d274980e32cb"
resource "cloudflare_dns_record" "txt_cf_bounce_domainkey_marisstella_app_2e287c4a" {
  comment                 = null
  content                 = "\"v=DKIM1; h=sha256; k=rsa; p=MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAiweykoi+o48IOGuP7GR3X0MOExCUDY/BCRHoWBnh3rChl7WhdyCxW3jgq1daEjPPqoi7sJvdg5hEQVsgVRQP4DcnQDVjGMbASQtrY4WmB1VebF+RPJB2ECPsEDTpeiI5ZyUAwJaVX7r6bznU67g7LvFq35yIo4sdlmtZGV+i0H4cpYH9+3JJ78k\" \"m4KXwaf9xUJCWF6nxeD+qG6Fyruw1Qlbds2r85U9dkNDVAS3gioCvELryh1TxKGiVTkg4wqHTyHfWsp7KD3WQHYJn0RyfJJu6YEmL77zonn7p2SRMvTMP3ZEXibnC9gz3nnhR6wcYL8Q7zXypKTMD58bTixDSJwIDAQAB\""
  data                    = null
  include_shadow_metadata = false
  name                    = "cf-bounce._domainkey.marisstella.app"
  priority                = null
  private_routing         = null
  proxied                 = false
  settings = {
    flatten_cname = null
    ipv4_only     = null
    ipv6_only     = null
  }
  tags    = []
  ttl     = 1
  type    = "TXT"
  zone_id = "d80eab23317aeac52c143f3e2fc92e58"
}

# __generated__ by OpenTofu from "a0d7d6f8e790676c9b0579f057cb527e/c729b7dd-2bce-4210-a961-e46aa09d28dd"
resource "cloudflare_d1_database" "grant_autopilot" {
  account_id            = "a0d7d6f8e790676c9b0579f057cb527e"
  fields                = null
  jurisdiction          = null
  name                  = "grant-autopilot"
  primary_location_hint = null
  read_replication = {
    mode = "disabled"
  }
}

# __generated__ by OpenTofu from "a0d7d6f8e790676c9b0579f057cb527e/44630c2a-2032-403b-8418-9967cc747976"
resource "cloudflare_d1_database" "monorepo_projects_edge" {
  account_id            = "a0d7d6f8e790676c9b0579f057cb527e"
  fields                = null
  jurisdiction          = null
  name                  = "monorepo-projects-edge"
  primary_location_hint = null
  read_replication = {
    mode = "disabled"
  }
}
