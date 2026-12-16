export type FounderConfigField = {
  key: string; label: string; description: string; type: "text" | "email" | "url" | "number" | "select" | "toggle";
  min?: number; max?: number; options?: {label:string;value:string}[]; readOnly?: boolean;
};
export type FounderConfigSection = "platform" | "security" | "communications" | "finance" | "integrations" | "maintenance" | "privacy" | "portals" | "audit" | "advanced";
export const FOUNDER_CONFIG_SECTIONS: readonly {key:FounderConfigSection;label:string;group:string;description:string;sensitive:boolean;fields:readonly FounderConfigField[]}[] = [
 {key:"platform",label:"Platform identity",group:"Foundation",description:"Global Academy identity, public contact details and regional defaults.",sensitive:false,fields:[
  {key:"academyName",label:"Academy display name",description:"Name used in supported platform identity surfaces.",type:"text",max:100},
  {key:"legalEntity",label:"Legal entity",description:"Registered operating entity for platform documentation.",type:"text",max:140},
  {key:"supportEmail",label:"Support email",description:"Public support contact address.",type:"email",max:180},
  {key:"publicWebsite",label:"Public website",description:"Canonical public Academy website.",type:"url",max:220},
  {key:"country",label:"Default country",description:"Default regional context for new platform records.",type:"text",max:80},
  {key:"currency",label:"Default currency",description:"Platform currency. Commercial prices remain controlled in the Pricing Catalogue.",type:"select",options:[{label:"Kenyan Shilling (KES)",value:"KES"},{label:"US Dollar (USD)",value:"USD"}]},
  {key:"timezone",label:"Default timezone",description:"Timezone used for platform-level schedules.",type:"select",options:[{label:"Africa/Nairobi",value:"Africa/Nairobi"},{label:"UTC",value:"UTC"},{label:"Africa/Kampala",value:"Africa/Kampala"},{label:"Africa/Dar_es_Salaam",value:"Africa/Dar_es_Salaam"}]},
  {key:"language",label:"Default language",description:"Default interface language preference.",type:"select",options:[{label:"English",value:"en"},{label:"Swahili",value:"sw"}]}
 ]},
 {key:"security",label:"Security & access",group:"Governance",description:"Session lifetime, verified-email access and administrator invitation expiry are enforced by server-side authentication paths. Changes require separate Founder approval.",sensitive:true,fields:[
  {key:"sessionHours",label:"Target session lifetime (hours)",description:"Enforced for newly issued Firebase session cookies. Existing sessions keep their original expiry.",type:"number",min:1,max:72},
  {key:"maxLoginAttempts",label:"Login attempt threshold",description:"Enforced for Academy email/password sign-in through the server-side gateway. Failed attempts are tracked using a keyed hash of the email and request IP; successful sign-in clears the counter. Direct calls to Firebase Authentication remain subject to Firebase's own abuse protections.",type:"number",min:3,max:20},
  {key:"lockoutMinutes",label:"Lockout duration (minutes)",description:"Enforced for Academy email/password sign-in through the server-side gateway after the configured number of failed attempts. The lock applies to the same email and request IP; direct Firebase Authentication requests remain subject to Firebase's own abuse protections.",type:"number",min:5,max:240},
  {key:"requireVerifiedEmail",label:"Require verified email",description:"Mandatory Academy-wide security control. Email verification cannot be disabled.",type:"toggle",readOnly:true},
  {key:"notifyPrivilegedChanges",label:"Alert on privileged access changes",description:"Policy preference for founder security alerts.",type:"toggle"},
  {key:"adminInvitationHours",label:"Administrator invitation expiry (hours)",description:"Enforced when the Founder creates a new administrator invitation. Existing invitations keep their original expiry.",type:"number",min:1,max:168}
 ]},
 {key:"communications",label:"Notifications",group:"Operations",description:"Platform communication defaults and delivery policy records.",sensitive:false,fields:[
  {key:"inAppEnabled",label:"In-app notifications",description:"Default platform notification channel preference.",type:"toggle"},
  {key:"emailEnabled",label:"Email delivery",description:"Email delivery preference. A delivery provider must be connected before messages can be sent.",type:"toggle"},
  {key:"smsEnabled",label:"SMS delivery",description:"SMS delivery preference. A delivery provider must be connected before messages can be sent.",type:"toggle"},
  {key:"maintenanceBannersEnabled",label:"Maintenance banners",description:"Default maintenance banner policy.",type:"toggle"},
  {key:"notificationRetentionDays",label:"Notification retention (days)",description:"Target retention policy for notification records.",type:"number",min:30,max:730},
  {key:"defaultNoticeHours",label:"Default maintenance notice (hours)",description:"Default notice lead time for planned maintenance.",type:"number",min:1,max:336}
 ]},
 {key:"finance",label:"Finance governance",group:"Governance",description:"Payment and commercial policy. Prices and transaction fees remain subject to Founder approval in the dedicated catalogue.",sensitive:true,fields:[
  {key:"refundReviewDays",label:"Refund review target (days)",description:"Internal target for reviewing refund requests.",type:"number",min:1,max:60},
  {key:"payoutApprovalRequired",label:"Require payout approval",description:"Policy record; payout processing remains a separate workflow.",type:"toggle"},
  {key:"institutionSettlementModel",label:"Institution settlement model",description:"Current approved settlement architecture.",type:"select",options:[{label:"Direct institution merchant",value:"direct_merchant"}],readOnly:true},
  {key:"institutionFeeEnabled",label:"Institution transaction fee",description:"Not approved. This remains disabled until explicit Founder approval.",type:"toggle",readOnly:true},
  {key:"institutionFeePercent",label:"Institution transaction fee (%)",description:"Not approved. No fee is activated by this settings page.",type:"number",min:0,max:0,readOnly:true}
 ]},
 {key:"integrations",label:"Infrastructure & integrations",group:"Operations",description:"Integration policy and connection readiness. Secrets are never entered or displayed here.",sensitive:true,fields:[
  {key:"webhookRetryLimit",label:"Webhook retry limit",description:"Target retry count for connected webhook consumers.",type:"number",min:1,max:20},
  {key:"integrationAlerting",label:"Alert on integration failures",description:"Founder alerting policy for connected providers.",type:"toggle"},
  {key:"storeProviderSecretsInUi",label:"Allow credentials in settings UI",description:"Always disabled. Credentials must remain in server-side secret storage.",type:"toggle",readOnly:true}
 ]},
 {key:"maintenance",label:"Maintenance operations",group:"Operations",description:"Default rules for the existing Founder Control Tower and maintenance workflows.",sensitive:false,fields:[
  {key:"allowPortalMaintenance",label:"Allow portal-specific maintenance",description:"Policy preference for scoped maintenance windows.",type:"toggle"},
  {key:"criticalApprovalRequired",label:"Require Founder approval for critical maintenance",description:"Keep the existing critical maintenance approval gate.",type:"toggle"},
  {key:"emergencyReasonRequired",label:"Require reason for emergency maintenance",description:"Require an explanation for emergency operations.",type:"toggle"},
  {key:"defaultNoticeHours",label:"Default notice period (hours)",description:"Default notice lead time for planned work.",type:"number",min:1,max:336}
 ]},
 {key:"privacy",label:"Data governance & privacy",group:"Governance",description:"Data handling policy records. Retention and deletion automation must be connected to the relevant services.",sensitive:true,fields:[
  {key:"auditRetentionDays",label:"Audit history retention (days)",description:"Target retention period for audit history.",type:"number",min:90,max:3650},
  {key:"notificationRetentionDays",label:"Notification retention (days)",description:"Target retention period for notification records.",type:"number",min:30,max:730},
  {key:"accountDeletionRequiresReview",label:"Require review before account deletion",description:"Governance policy for account deletion requests.",type:"toggle"},
  {key:"dataExportRequiresApproval",label:"Require approval for sensitive data exports",description:"Governance policy for sensitive export requests.",type:"toggle"}
 ]},
 {key:"portals",label:"Portal governance",group:"Platform",description:"Registration and portal availability policy records. Changes are not automatically applied to every route until the relevant module consumes them.",sensitive:false,fields:[
  {key:"studentRegistrationEnabled",label:"Student registration",description:"Public registration policy.",type:"toggle"},
  {key:"instructorApplicationsEnabled",label:"Instructor applications",description:"Public instructor application policy.",type:"toggle"},
  {key:"institutionApplicationsEnabled",label:"Institution applications",description:"Public institution application policy.",type:"toggle"},
  {key:"publicMarketplaceEnabled",label:"Public marketplace",description:"Marketplace visibility policy.",type:"toggle"},
  {key:"adminSelfRegistrationEnabled",label:"Public administrator registration",description:"Administrator access is invitation-only; keep disabled.",type:"toggle",readOnly:true}
 ]},
 {key:"audit",label:"Audit & compliance",group:"Governance",description:"Audit reporting and traceability preferences.",sensitive:false,fields:[
  {key:"recordConfigurationChanges",label:"Record configuration changes",description:"Required for governance and rollback traceability.",type:"toggle",readOnly:true},
  {key:"requireChangeReasons",label:"Require reasons for changes",description:"Require a reason when saving or requesting configuration changes.",type:"toggle",readOnly:true},
  {key:"exportConfirmationRequired",label:"Confirm before audit exports",description:"Policy for future audit export workflows.",type:"toggle"},
  {key:"snapshotBeforeSensitiveChanges",label:"Create snapshots before sensitive changes",description:"Snapshot policy preference. Create snapshots manually from Recovery & Snapshots.",type:"toggle"}
 ]},
 {key:"advanced",label:"Advanced controls",group:"Platform",description:"Recovery and emergency-control governance. Destructive platform-wide switches are intentionally not exposed here.",sensitive:true,fields:[
  {key:"configurationVersioning",label:"Configuration version history",description:"Append-only change history is enabled.",type:"toggle",readOnly:true},
  {key:"restoreRequiresApproval",label:"Require approval before snapshot restore",description:"Snapshot restoration always enters the approval queue.",type:"toggle",readOnly:true},
  {key:"emergencyLockdownEnabled",label:"Emergency lockdown",description:"Not available as a live switch in this build. Emergency access restrictions require a separately tested runbook.",type:"toggle",readOnly:true}
 ]}
];
export const FOUNDER_CONFIG_DEFAULTS: Record<FounderConfigSection,Record<string,string|number|boolean>> = {
 platform:{academyName:"Spark Stack Academy",legalEntity:"Spark Stack International Tech Firm",supportEmail:"",publicWebsite:"",country:"Kenya",currency:"KES",timezone:"Africa/Nairobi",language:"en"},
 security:{sessionHours:12,maxLoginAttempts:5,lockoutMinutes:15,requireVerifiedEmail:true,notifyPrivilegedChanges:true,adminInvitationHours:48},
 communications:{inAppEnabled:true,emailEnabled:false,smsEnabled:false,maintenanceBannersEnabled:true,notificationRetentionDays:180,defaultNoticeHours:24},
 finance:{refundReviewDays:7,payoutApprovalRequired:true,institutionSettlementModel:"direct_merchant",institutionFeeEnabled:false,institutionFeePercent:0},
 integrations:{webhookRetryLimit:5,integrationAlerting:true,storeProviderSecretsInUi:false},
 maintenance:{allowPortalMaintenance:true,criticalApprovalRequired:true,emergencyReasonRequired:true,defaultNoticeHours:24},
 privacy:{auditRetentionDays:365,notificationRetentionDays:180,accountDeletionRequiresReview:true,dataExportRequiresApproval:true},
 portals:{studentRegistrationEnabled:true,instructorApplicationsEnabled:true,institutionApplicationsEnabled:true,publicMarketplaceEnabled:true,adminSelfRegistrationEnabled:false},
 audit:{recordConfigurationChanges:true,requireChangeReasons:true,exportConfirmationRequired:true,snapshotBeforeSensitiveChanges:true},
 advanced:{configurationVersioning:true,restoreRequiresApproval:true,emergencyLockdownEnabled:false}
};
