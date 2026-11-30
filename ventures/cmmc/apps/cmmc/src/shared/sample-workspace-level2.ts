// The Level 2 sample workspace: the same made-up 18-person CNC shop, now holding CUI (drawings a prime
// marks CUI) and preparing for a CMMC Level 2 certification assessment. All 110 NIST SP 800-171 Rev. 2
// requirements are recorded, so a shop on any plan can read what the paid Level 2 workspace produces:
// the SPRS score, the SSP with a statement per requirement, and a POA&M (Level 2 pages are read only
// without the Level 2 plan; nothing here records anything for the viewer).
//
// The gaps are chosen to teach the scoring rules rather than to flatter: 3.13.11 takes the reduced
// 3-point deduction for encryption that is not FIPS-validated, four 1-point requirements are open and
// on the POA&M, and 3.11.2 (5 points) is only partly in place, which keeps the shop from a Conditional
// status even though its score is above 88 (32 CFR 170.21(a)(2)(ii) allows only 1-point requirements,
// and 3.13.11's reduced case, on a POA&M). Every name is invented; no product is named, so nothing
// here claims a real product's validation or certification. Pure data; the worker writes it.
import { LEVEL2_REQUIREMENTS } from "./controls/level2";
import type { ImplementationStatus, PartialCreditKey } from "./controls/scoring";
import type { SampleRecord } from "./sample-workspace";

export const SAMPLE_LEVEL2_ORG_NAME = "Sample shop, Level 2 (made-up data)";

export const SAMPLE_PROFILE_LEVEL2 = {
  targetLevel: 2 as const,
  legalName: "Example Precision Machining LLC (sample)",
  cageCode: "",
  systemName: "SAMPLE: Example Precision Machining CUI enclave",
  systemDescription:
    "SAMPLE DATA, not a real company. An 18-person CNC job shop making machined housings for a defense " +
    "prime whose contract includes DFARS 252.204-7012. The prime's drawings and specifications arrive " +
    "marked CUI through its supplier portal. CUI is kept only in a separate enclave: four engineering " +
    "workstations used for CAM programming and quoting, an enclave file server, an enclave-only printer " +
    "and the shop's cloud email and file tenant, which the shop uses for CUI under the provider's " +
    "FedRAMP Moderate (or equivalent) documentation. The rest of the office is outside the enclave and " +
    "holds no CUI.",
  boundaryDescription:
    "In scope: the four engineering workstations, the enclave file server, the enclave printer, the " +
    "enclave firewall and switch, and the cloud tenant. Security protection assets: the firewall, the " +
    "device management and log services, and the managed service provider's remote support tool. " +
    "Specialized assets: the CNC machine controllers, which receive programs from the enclave over a " +
    "wired link and have no internet access; they are on the asset list and described here, not " +
    "assessed against the requirements. Out of scope: the front-office PCs, the guest Wi-Fi and the " +
    "accounting system.",
  environmentDescription:
    "One building. The enclave workstations and file server are in the engineering room, which has a " +
    "badge lock; the server and network equipment are in a locked rack inside it. The shop floor is " +
    "next door. A managed firewall separates the enclave network, the office network, the guest Wi-Fi " +
    "and the machine network.",
  connectionsDescription:
    "The cloud email and file tenant; the prime's supplier portal (browser only); the managed service " +
    "provider's remote support tool (multifactor, owner approves each session); the device " +
    "management and log services. No other remote access to the enclave.",
  sspUpdateFrequency:
    "Every year, after any change to the enclave, and whenever a POA&M item closes",
  affirmingOfficial: "Sam Example, Owner (sample)",
};

export interface SampleLevel2Record extends SampleRecord {
  partialCredit?: PartialCreditKey;
}

type Row = [nistId: string, status: ImplementationStatus, statement: string, notes?: string];

const I = "implemented" as const;

const ROWS: readonly Row[] = [
  // ---- Access Control ----
  [
    "3.1.1",
    I,
    "Each person has a named account in the cloud tenant, which also signs in to the enclave workstations and file server. Accounts are created by the office manager from the hiring checklist and disabled on the last day; enclave access needs the owner's approval on the access request form. Only workstations enrolled in device management can sign in. Service accounts are listed on the access register with an owner.",
  ],
  [
    "3.1.2",
    I,
    "Access is by group: Engineering (programmers and quoting), Office and Admins. Only Engineering can open the CUI folders on the file server and in the cloud tenant; the job-tracking software gives machinists a role that cannot see customer drawings.",
  ],
  [
    "3.1.3",
    I,
    "CUI stays in the enclave: the cloud tenant's sharing settings block links to anyone outside the organization and the prime's portal domain, and the enclave firewall allows outbound traffic only to the tenant, the prime's portal, updates and the support tool.",
  ],
  [
    "3.1.4",
    I,
    "The office manager creates accounts and the owner approves enclave access; neither reviews their own requests. The managed service provider changes firewall rules only on a ticket the owner approved, and the log review is done by someone other than the admin who made the change.",
  ],
  [
    "3.1.5",
    I,
    "Users are standard users on every workstation. Two people hold admin roles (the owner and the provider's named engineer), each with a separate admin account used only for admin work. Permissions are reviewed every quarter against the access register.",
  ],
  [
    "3.1.6",
    I,
    "Admins use their everyday standard account for email and browsing and sign in with the separate admin account only to administer; admin accounts have no mailbox.",
  ],
  [
    "3.1.7",
    I,
    "Standard users cannot install software or change security settings (device management policy). Use of admin rights is logged by the tenant and the workstations and forwarded to the log service.",
  ],
  [
    "3.1.8",
    I,
    "Accounts lock for 15 minutes after 5 failed sign-ins, on the tenant and on the workstations.",
  ],
  [
    "3.1.9",
    I,
    "The workstations show a sign-in banner saying the system holds CUI, that use is monitored and that misuse may be reported. CUI folders and the printer cover sheet carry the CUI marking.",
  ],
  [
    "3.1.10",
    "partially_implemented",
    "",
    "Sample: the workstations lock after 15 minutes, but two older engineering workstations show the desktop until the screen saver starts. Fix in device management (POA&M).",
  ],
  [
    "3.1.11",
    I,
    "Cloud tenant sessions end after 12 hours or 2 hours idle; the remote support session closes when the technician disconnects or after 30 minutes idle.",
  ],
  [
    "3.1.12",
    I,
    "The only remote access is the provider's support tool. Each session needs the owner's approval on screen, is recorded by the tool, and the session list is reviewed in the monthly log review.",
  ],
  [
    "3.1.13",
    I,
    "Remote support sessions are encrypted end to end with TLS by the support tool; there is no other remote access.",
  ],
  [
    "3.1.14",
    I,
    "All remote access goes through the support tool's gateway, the one managed access point allowed through the enclave firewall.",
  ],
  [
    "3.1.15",
    I,
    "Remote execution of admin commands is limited to the provider's named engineer, and each session is approved by the owner.",
  ],
  [
    "3.1.16",
    "not_applicable",
    "",
    "Sample: the enclave has no wireless network; Wi-Fi is disabled on the workstations by policy and the guest Wi-Fi is on a separate network outside the enclave. An assessor will still want to see the setting.",
  ],
  ["3.1.17", "not_applicable", "", "Sample: no wireless access to the enclave (see 3.1.16)."],
  [
    "3.1.18",
    I,
    "Phones and tablets cannot reach CUI: the cloud tenant allows CUI folders to be opened only from enrolled enclave workstations, and personal devices cannot connect to the enclave network.",
  ],
  [
    "3.1.19",
    I,
    "No mobile device holds CUI (see 3.1.18). The one enclave laptop, used for walking the shop floor, has full-disk encryption on.",
  ],
  [
    "3.1.20",
    I,
    "Staff may not use personal or other external systems for CUI (acceptable use policy, signed yearly). The tenant blocks sign-in from unenrolled devices, so an external system cannot open CUI.",
  ],
  [
    "3.1.21",
    I,
    "Portable storage is blocked on the enclave workstations except the registered encrypted drives (see 3.8.7), which are not used on external systems.",
  ],
  [
    "3.1.22",
    I,
    "Only the office manager posts to the company website and social pages, and checks each post for CUI first; no CUI is posted on public systems.",
  ],
  // ---- Awareness and Training ----
  [
    "3.2.1",
    I,
    "Everyone with an account takes security awareness training at hire and every year (phishing, CUI handling, reporting); the People tab records completion dates.",
  ],
  [
    "3.2.2",
    I,
    "The owner and the provider's engineer take role training on the enclave's admin tasks; programmers are trained on marking and storing CUI drawings before getting enclave access.",
  ],
  [
    "3.2.3",
    I,
    "The yearly training includes recognizing and reporting insider threat indicators, with who to tell (the owner, or the office manager if it concerns the owner).",
  ],
  // ---- Audit and Accountability ----
  [
    "3.3.1",
    I,
    "The tenant's audit log, the workstation and server security logs and the firewall log are forwarded to the log service and kept for one year (the shop's choice). Logged events are listed in the logging procedure.",
  ],
  [
    "3.3.2",
    I,
    "Every log entry carries the named account; there are no shared accounts in the enclave, so actions trace to a person.",
  ],
  [
    "3.3.3",
    I,
    "The list of logged events is reviewed each year and after an incident, at the same meeting as the SSP review.",
  ],
  [
    "3.3.4",
    "not_implemented",
    "",
    "Sample: nobody is told if a workstation stops sending logs. The log service can alert on a silent source; turn it on (POA&M).",
  ],
  [
    "3.3.5",
    I,
    "The provider reviews the combined logs every month and on any alert, following the incident procedure when something looks wrong; the review is noted in the log book.",
  ],
  [
    "3.3.6",
    I,
    "The log service filters and exports reports by user, device and date for reviews and investigations.",
  ],
  [
    "3.3.7",
    I,
    "Workstations and the server synchronize time from the domain's time source, which follows the national time servers; the firewall uses the same source.",
  ],
  [
    "3.3.8",
    I,
    "Logs are read only to everyone but the two admins; the log service keeps them where workstation users cannot change or delete them.",
  ],
  [
    "3.3.9",
    I,
    "Only the two admins can change logging settings in the tenant, the log service or the firewall.",
  ],
  // ---- Configuration Management ----
  [
    "3.4.1",
    I,
    "The asset list (Assets tab) holds every enclave device and the software on it; a written baseline for the workstations and server is kept with the device management profiles and reviewed every year.",
  ],
  [
    "3.4.2",
    I,
    "Device management enforces the baseline settings on every enclave workstation (password, lock, encryption, firewall, blocked devices); changes from it show in the monthly compliance report.",
  ],
  [
    "3.4.3",
    I,
    "Changes to the enclave are requested on the change log, approved by the owner, made by the provider and closed with what was done; emergency changes are written up the next day.",
  ],
  [
    "3.4.4",
    I,
    "Each change request has a line on its security impact, checked by the provider before the owner approves it.",
  ],
  [
    "3.4.5",
    I,
    "Only the two admins can change enclave systems; the server rack is locked and the change log records who made each change.",
  ],
  [
    "3.4.6",
    I,
    "Enclave workstations run only the CAM, CAD viewer, office and quoting software in the baseline; nothing else is installed.",
  ],
  [
    "3.4.7",
    I,
    "Unneeded services and ports are turned off in the baseline; the enclave firewall denies everything not on its allow list, reviewed every year.",
  ],
  [
    "3.4.8",
    I,
    "Application control allows only the software on the approved list to run on enclave workstations (deny all, permit by exception); the list is reviewed with the baseline.",
  ],
  [
    "3.4.9",
    "not_implemented",
    "",
    "Sample: there is no written rule yet on what users may install, and no monthly report of installed software. Write the rule and turn the report on (POA&M).",
  ],
  // ---- Identification and Authentication ----
  [
    "3.5.1",
    I,
    "Users have named accounts; devices are identified by their enrollment in device management; service accounts are on the access register.",
  ],
  [
    "3.5.2",
    I,
    "Users, admin accounts and devices authenticate before access: a password and second factor for people, the enrollment certificate for devices.",
  ],
  [
    "3.5.3",
    I,
    "Multifactor authentication is required for every account, standard and admin, for every sign-in to the tenant and the enclave workstations.",
  ],
  [
    "3.5.4",
    I,
    "Sign-in uses the tenant's modern authentication (challenge-response with time-limited tokens); older protocols that resend passwords are turned off.",
  ],
  [
    "3.5.5",
    I,
    "Account names are never reused for a different person; a leaver's account is kept disabled, not renamed.",
  ],
  ["3.5.6", I, "Accounts unused for 90 days are disabled; the quarterly access review checks it."],
  [
    "3.5.7",
    I,
    "Passwords need at least 14 characters, and the tenant rejects common and breached passwords.",
  ],
  ["3.5.8", I, "The last 24 passwords cannot be reused."],
  ["3.5.9", I, "New accounts get a one-time password that must be changed at first sign-in."],
  [
    "3.5.10",
    I,
    "Passwords are stored only as salted hashes by the tenant and the workstations and sent only over encrypted connections.",
  ],
  ["3.5.11", I, "Passwords are masked as they are typed on every sign-in screen."],
  // ---- Incident Response ----
  [
    "3.6.1",
    I,
    "A written incident response plan covers preparation, detection, analysis, containment, recovery and user response, with the provider's contact and steps for each; the Incidents tab keeps it.",
  ],
  [
    "3.6.2",
    I,
    "Incidents are logged in the register on the Incidents tab. The plan says who decides whether DFARS 252.204-7012 applies, and that a cyber incident is reported to DoD within 72 hours of discovery, with images kept 90 days.",
  ],
  [
    "3.6.3",
    I,
    "The plan is tested every year with a tabletop exercise run by the provider; the last test and what changed are on the Incidents tab.",
  ],
  // ---- Maintenance ----
  [
    "3.7.1",
    I,
    "The provider patches and maintains the enclave systems on a monthly schedule and records each visit in the maintenance log.",
  ],
  [
    "3.7.2",
    I,
    "Maintenance is done only by the provider's named engineer with approved tools; diagnostic tools are kept on the provider's managed laptop and listed in the maintenance procedure.",
  ],
  [
    "3.7.3",
    I,
    "Equipment sent away for repair has its drive removed and kept, or wiped and logged, before it leaves.",
  ],
  [
    "3.7.4",
    I,
    "Diagnostic media is scanned for malicious code on a standalone scanning station before use in the enclave.",
  ],
  [
    "3.7.5",
    I,
    "Remote maintenance uses the support tool, which needs multifactor sign-in and the owner's approval for each session; sessions end when the work is done.",
  ],
  [
    "3.7.6",
    I,
    "Outside technicians without enclave access (for example the printer engineer) are escorted and watched by the office manager for the whole visit.",
  ],
  // ---- Media Protection ----
  [
    "3.8.1",
    I,
    "Paper drawings marked CUI are kept in a locked cabinet in the engineering room when not in use and go to the floor in job folders that return at the end of the shift; encrypted drives are kept in the same cabinet.",
  ],
  ["3.8.2", I, "Only Engineering has keys to the cabinet and can unlock the encrypted drives."],
  [
    "3.8.3",
    I,
    "Paper CUI is cross-cut shredded in the engineering room; drives are wiped with a purge tool or physically destroyed, and each disposal is logged.",
  ],
  [
    "3.8.4",
    I,
    "Printed CUI carries the CUI banner from the drawing; the enclave printer adds a CUI cover sheet; encrypted drives are labelled CUI.",
  ],
  [
    "3.8.5",
    I,
    "CUI media leaving the building is logged out and back in, carried by an Engineering employee, and kept with them.",
  ],
  ["3.8.6", I, "CUI moves on digital media only on the registered encrypted drives."],
  [
    "3.8.7",
    I,
    "Device management blocks USB storage on enclave workstations except the registered encrypted drives, one per CNC programmer.",
  ],
  [
    "3.8.8",
    I,
    "Drives with no registered owner are blocked (see 3.8.7), and staff are told to hand any found drive to the office manager unopened.",
  ],
  [
    "3.8.9",
    I,
    "Backups of the file server are encrypted before they leave it and kept with the backup service; the key is held by the owner.",
  ],
  // ---- Personnel Security ----
  [
    "3.9.1",
    I,
    "Before enclave access, new hires pass the shop's background check (identity, employment eligibility, references) and are checked against the prime's export rules; the date is on the People tab.",
  ],
  [
    "3.9.2",
    I,
    "On a leaver's last day the office manager disables the account and collects the badge, keys and drive (leaving checklist); a transfer out of Engineering removes the CUI group the same day.",
  ],
  // ---- Physical Protection ----
  [
    "3.10.1",
    I,
    "The engineering room has a badge lock; only Engineering and the two admins have badges for it. The server rack inside is locked.",
  ],
  [
    "3.10.2",
    I,
    "The building has an alarm and the engineering room door is on camera; the office manager checks the badge log weekly.",
  ],
  ["3.10.3", I, "Visitors sign in, wear a visitor badge and are escorted in the engineering room."],
  [
    "3.10.4",
    I,
    "The badge system logs every door opening, and the paper visitor log is kept for a year.",
  ],
  [
    "3.10.5",
    I,
    "Badges and keys are listed on the badge register, collected on leaving, and the rack key is held by the owner.",
  ],
  [
    "3.10.6",
    "not_implemented",
    "",
    "Sample: the owner sometimes reviews drawings on the enclave laptop at home and there is no written rule for that. Write the alternate work site rules (POA&M).",
  ],
  // ---- Risk Assessment ----
  [
    "3.11.1",
    I,
    "The owner and the provider assess risk to the enclave every year and after a big change, using the risk register; the last assessment is kept as evidence.",
  ],
  [
    "3.11.2",
    "partially_implemented",
    "",
    "Sample: the provider scans the workstations monthly, but the file server and firewall are not scanned. 3.11.2 is worth 5 points, so it cannot go on a POA&M and must be in place before the assessment.",
  ],
  [
    "3.11.3",
    I,
    "Findings are fixed within 30 days for critical and high, 90 for the rest, or recorded on the risk register with a reason.",
  ],
  // ---- Security Assessment ----
  [
    "3.12.1",
    I,
    "The provider assesses the controls every year against this workspace's requirement list and records the results here, before the annual affirmation.",
  ],
  [
    "3.12.2",
    I,
    "Gaps go on the POA&M on this workspace with an owner and a date, and are reviewed at the monthly meeting.",
  ],
  [
    "3.12.3",
    I,
    "Monthly: the device management compliance report, the log review and the open POA&M items are checked at the owner's meeting with the provider.",
  ],
  [
    "3.12.4",
    I,
    "This document is the system security plan. It describes the boundary, environment, connections and how each requirement is met, and is reviewed every year and after changes.",
  ],
  // ---- System and Communications Protection ----
  [
    "3.13.1",
    I,
    "The enclave firewall controls traffic at the enclave's edge and between the enclave and the office, guest and machine networks; its log is reviewed monthly.",
  ],
  [
    "3.13.2",
    I,
    "The enclave is a separate network segment with its own firewall rules, standard user accounts and a hardened baseline, documented in the network diagram.",
  ],
  [
    "3.13.3",
    I,
    "Admin work is done with separate admin accounts through the device management console, not from users' everyday sessions.",
  ],
  [
    "3.13.4",
    I,
    "Shared folders are set per group, the printer clears jobs after printing, and workstations are not shared between users with different access.",
  ],
  [
    "3.13.5",
    I,
    "The company website is hosted outside the enclave by a web host, and the guest Wi-Fi is on its own network; nothing public is inside the enclave.",
  ],
  [
    "3.13.6",
    I,
    "The enclave firewall denies all traffic by default and allows only the listed destinations (see 3.1.3).",
  ],
  [
    "3.13.7",
    I,
    "There is no VPN; the remote support tool does not allow split tunneling into the enclave.",
  ],
  [
    "3.13.8",
    I,
    "CUI is sent only through the tenant and the prime's portal over TLS; email with CUI uses the tenant's message encryption.",
  ],
  [
    "3.13.9",
    I,
    "Sessions end at sign-out or after the idle timeouts in 3.1.11; the firewall drops idle connections after 30 minutes.",
  ],
  [
    "3.13.10",
    I,
    "Encryption keys are managed by the tenant and device management; the recovery keys for the workstation disks are stored in device management, and the backup key is held by the owner.",
  ],
  [
    "3.13.11",
    "partially_implemented",
    "",
    "Sample: CUI is encrypted in transit and at rest, but FIPS mode is not turned on for the workstation disk encryption and the encrypted drives' modules have not been checked on NIST's validated modules list. Scored with the reduced 3-point deduction; on the POA&M.",
  ],
  [
    "3.13.12",
    I,
    "Webcams and microphones on enclave workstations show a light when in use and cannot be switched on remotely; meeting software is not installed in the enclave.",
  ],
  [
    "3.13.13",
    I,
    "The browser blocks unsigned add-ons and runs only add-ons on the approved list; macros from the internet are blocked.",
  ],
  [
    "3.13.14",
    I,
    "The shop's phones are on the office network, outside the enclave, and the phone provider's admin portal uses multifactor sign-in.",
  ],
  [
    "3.13.15",
    I,
    "Sessions with the tenant and the portal are protected by TLS with certificate checking, which stops session hijacking.",
  ],
  [
    "3.13.16",
    I,
    "CUI at rest is encrypted on the workstations, the file server and the encrypted drives, and in the tenant.",
  ],
  // ---- System and Information Integrity ----
  [
    "3.14.1",
    I,
    "Updates are installed monthly by the provider, and critical updates within 7 days; the device management report shows any device behind.",
  ],
  [
    "3.14.2",
    I,
    "Antivirus runs on every enclave workstation and the server, and email is filtered by the tenant.",
  ],
  [
    "3.14.3",
    I,
    "The provider subscribes to vendor and CISA advisories and acts on those that affect the enclave, noting them in the monthly report.",
  ],
  [
    "3.14.4",
    I,
    "Antivirus signatures update automatically every day; the monthly report shows any device that has not updated.",
  ],
  [
    "3.14.5",
    I,
    "A full scan runs weekly, and files are scanned in real time when downloaded, opened or copied from a drive.",
  ],
  [
    "3.14.6",
    I,
    "The firewall's intrusion prevention watches inbound and outbound traffic, and the log service alerts the provider on attack patterns.",
  ],
  [
    "3.14.7",
    I,
    "The monthly log review looks for unauthorized use (sign-ins at odd hours, from new places, or failed admin actions), as described in the logging procedure.",
  ],
];

/** One record per Level 2 requirement, with the state the sample is meant to show. */
export const SAMPLE_RECORDS_LEVEL2: readonly SampleLevel2Record[] = ROWS.map(
  ([nistId, status, statement, notes]) => {
    const req = LEVEL2_REQUIREMENTS.find((r) => r.nistId === nistId);
    if (!req) throw new Error(`sample: unknown requirement ${nistId}`);
    return {
      controlId: req.id,
      status,
      statement,
      notes: notes ?? "",
      ...(nistId === "3.13.11" ? { partialCredit: "encryption_not_fips" as const } : {}),
    };
  },
);

export interface SamplePoamItem {
  controlId: string;
  weakness: string;
  remediation: string;
  milestones: string;
  responsible: string;
  /** Days from the day the sample is opened, so the dates are never already overdue. */
  dueInDays: number;
}

const idOf = (nistId: string) => {
  const req = LEVEL2_REQUIREMENTS.find((r) => r.nistId === nistId);
  if (!req) throw new Error(`sample: unknown requirement ${nistId}`);
  return req.id;
};

/**
 * The plan of action for the open gaps. 3.11.2 is on it as well, to show the workspace marking an
 * item that 32 CFR 170.21 does not let count toward a Conditional status.
 */
export const SAMPLE_POAM_LEVEL2: readonly SamplePoamItem[] = [
  {
    controlId: idOf("3.13.11"),
    weakness:
      "Encryption protecting CUI is not confirmed FIPS-validated (workstation disks, drives).",
    remediation:
      "Turn on FIPS mode for the workstation disk encryption; replace the encrypted drives with models whose module is on NIST's validated list.",
    milestones: "Check the module certificates; order the drives; change the policy; re-test.",
    responsible: "Managed service provider (sample)",
    dueInDays: 90,
  },
  {
    controlId: idOf("3.1.10"),
    weakness: "Two engineering workstations show the desktop until the screen saver starts.",
    remediation: "Apply the lock-screen policy that hides the display to all enclave workstations.",
    milestones: "Policy change; check both workstations.",
    responsible: "Managed service provider (sample)",
    dueInDays: 30,
  },
  {
    controlId: idOf("3.3.4"),
    weakness: "No alert when an enclave system stops sending logs.",
    remediation:
      "Turn on the log service's silent-source alert, sent to the provider and the owner.",
    milestones: "Configure the alert; unplug one workstation as a test.",
    responsible: "Managed service provider (sample)",
    dueInDays: 30,
  },
  {
    controlId: idOf("3.4.9"),
    weakness: "No written rule on user-installed software and no monitoring of installs.",
    remediation:
      "Add the rule to the acceptable use policy; turn on the monthly installed-software report.",
    milestones: "Policy update; staff sign it; first report reviewed.",
    responsible: "Sam Example, Owner (sample)",
    dueInDays: 60,
  },
  {
    controlId: idOf("3.10.6"),
    weakness: "No written safeguards for CUI when the enclave laptop is used at home.",
    remediation:
      "Write the alternate work site rules (locked storage, no printing, no family use) and train the owner.",
    milestones: "Write the rules; sign them; add to training.",
    responsible: "Sam Example, Owner (sample)",
    dueInDays: 45,
  },
  {
    controlId: idOf("3.11.2"),
    weakness: "The enclave file server and firewall are not scanned for vulnerabilities.",
    remediation: "Add both to the provider's monthly scan; fix findings per 3.11.3.",
    milestones: "Add the targets; first scan; findings fixed.",
    responsible: "Managed service provider (sample)",
    dueInDays: 30,
  },
];

/** Every Level 2 requirement once and nothing else; a test pins it so the library and sample agree. */
export function sampleCoversLevel2(
  records: readonly SampleRecord[] = SAMPLE_RECORDS_LEVEL2,
): boolean {
  const want = LEVEL2_REQUIREMENTS.map((r) => r.id).sort();
  const got = records.map((r) => r.controlId).sort();
  return want.length === got.length && want.every((id, i) => id === got[i]);
}
