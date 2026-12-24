import type { CannedPanelDefinition } from './index'

/**
 * Identity security consultancies: identity governance (IGA), access management
 * (IAM), and privileged access (PAM) consulting, implementation, and managed
 * services. Buyers are security and identity leaders at midsize and large
 * organizations, who mostly hire nationally, so few questions name a town.
 *
 * Written 2026-12-24. Domain lists corrected the same day from a live snapshot
 * of an identity security consultancy.
 */
export const identitySecurity: CannedPanelDefinition = {
  slug: 'identity-security',
  name: 'Identity security consulting (IAM, PAM, IGA)',

  questions: [
    { c: 'service-geo', q: '{service} consultants in {state}' },
    { c: 'service-geo', q: 'identity and access management consulting firms in {state}' },
    { c: 'service-geo', q: 'best IAM consulting companies in the US' },
    { c: 'service-geo', q: 'best SailPoint implementation partners' },
    { c: 'service-geo', q: 'top CyberArk consulting partners' },
    { c: 'service-geo', q: 'Okta implementation partners in the US' },
    { c: 'service-geo', q: 'Microsoft Entra ID consultants in {state}' },
    { c: 'service-geo', q: 'Ping Identity consulting and support companies' },
    { c: 'service-geo', q: 'managed identity services providers' },
    { c: 'service-geo', q: 'privileged access management consultants in {state}' },
    { c: 'service-geo', q: 'identity governance consulting firms near {city}, {state}' },

    { c: 'cost', q: 'how much does a SailPoint implementation cost' },
    { c: 'cost', q: 'how much does it cost to implement privileged access management' },
    { c: 'cost', q: 'IAM consultant hourly rates' },
    { c: 'cost', q: 'managed IAM services pricing' },
    { c: 'cost', q: 'cost of an identity and access management assessment' },
    { c: 'cost', q: 'in-house IAM team vs managed identity services cost' },
    { c: 'cost', q: 'how to budget for an identity governance program' },

    { c: 'regulation', q: 'SOX user access review requirements' },
    { c: 'regulation', q: 'HIPAA access control requirements for hospitals' },
    { c: 'regulation', q: 'PCI DSS requirements for privileged access' },
    { c: 'regulation', q: 'NYDFS cybersecurity rule access privilege requirements' },
    { c: 'regulation', q: 'cyber insurance requirements for privileged access management' },

    { c: 'comparison', q: 'IAM vs PAM vs IGA' },
    { c: 'comparison', q: 'SailPoint vs Saviynt for identity governance' },
    { c: 'comparison', q: 'CyberArk vs BeyondTrust vs Delinea' },
    { c: 'comparison', q: 'Okta vs Microsoft Entra ID for a large company' },
    { c: 'comparison', q: 'SailPoint IdentityIQ vs Identity Security Cloud' },
    { c: 'comparison', q: 'boutique IAM consultancy vs large systems integrator' },

    { c: 'technical', q: 'what is identity governance and administration' },
    { c: 'technical', q: 'what is privileged access management' },
    { c: 'technical', q: 'how long does an IGA implementation take' },
    { c: 'technical', q: 'what is joiner mover leaver automation' },
    { c: 'technical', q: 'how do user access certifications work' },
    { c: 'technical', q: 'what is just in time privileged access' },
    { c: 'technical', q: 'what does an IAM consultant do' },
    { c: 'technical', q: 'how to manage non-human identities and service accounts' },

    { c: 'application', q: 'migrating from SailPoint IdentityIQ to the cloud' },
    { c: 'application', q: 'connecting an HR system to SailPoint' },
    { c: 'application', q: 'automating access removal when employees leave' },
    { c: 'application', q: 'merging identity systems after an acquisition' },
    { c: 'application', q: 'rolling out single sign-on across hundreds of applications' },
    { c: 'application', q: 'moving CyberArk to Privilege Cloud' },
    { c: 'application', q: 'gathering requirements for an IAM project' },

    { c: 'problem', q: 'our SailPoint implementation is stalled' },
    { c: 'problem', q: 'failed an audit on user access reviews' },
    { c: 'problem', q: 'too many users with admin rights' },
    { c: 'problem', q: 'our only IAM engineer is leaving' },
    { c: 'problem', q: 'access reviews take too long and managers rubber stamp them' },
    { c: 'problem', q: 'onboarding applications into our identity platform is too slow' },

    { c: 'vendor-selection', q: 'how to choose an IAM consulting partner' },
    { c: 'vendor-selection', q: 'questions to ask a SailPoint implementation partner' },
    { c: 'vendor-selection', q: 'what should be in an IAM consulting statement of work' },
    { c: 'vendor-selection', q: 'how to evaluate a managed identity services provider' },
    { c: 'vendor-selection', q: 'red flags when hiring an IAM consultant' },
    { c: 'vendor-selection', q: 'IAM request for proposal template' },

    { c: 'buyer-role', q: 'identity governance consultant for a hospital system' },
    { c: 'buyer-role', q: 'privileged access management consultant for a bank' },
    { c: 'buyer-role', q: 'identity and access management help for a law firm' },
    { c: 'buyer-role', q: 'CISO looking for an identity security partner' },
    { c: 'buyer-role', q: 'IAM consulting for a manufacturing company' },
    { c: 'buyer-role', q: 'identity management consultants for a university' },
  ],

  directoryDomains: [
    'clutch.co', 'goodfirms.co', 'designrush.com', 'upcity.com', 'g2.com', 'capterra.com',
    'trustradius.com', 'peerspot.com', 'softwareadvice.com', 'getapp.com', 'sourceforge.net',
    'techbehemoths.com', 'expertise.com', 'cloudtango.net', 'yelp.com', 'bbb.org',
    'facebook.com', 'instagram.com', 'linkedin.com', 'upwork.com', 'toptal.com',
    'indeed.com', 'glassdoor.com', 'ziprecruiter.com', 'dice.com',
    // Partner directories, "top firms" lists, and lead databases.
    'elioplus.com', 'themanifest.com', 'scoutner.com', 'techvendorindex.com', 'topfirmawards.com',
    'partnerstandard.com', 'companyindexpro.com', 'peekwire.com', 'saaspicks.org', 'bytvio.com',
    'gaugius.com', 'axiobench.com', 'aeroleads.com', 'revenuebase.ai', 'freelancermap.com',
  ],

  referenceDomains: [
    // Identity vendors: consultancies implement these platforms rather than compete with them.
    'sailpoint.com', 'cyberark.com', 'okta.com', 'auth0.com', 'pingidentity.com', 'forgerock.com',
    'saviynt.com', 'beyondtrust.com', 'delinea.com', 'oneidentity.com', 'onelogin.com',
    'omadaidentity.com', 'microsoft.com', 'ibm.com', 'oracle.com', 'broadcom.com',
    'google.com', 'amazon.com', 'hashicorp.com', 'jumpcloud.com', 'duo.com', 'rsa.com',
    'crowdstrike.com', 'paloaltonetworks.com', 'conductorone.com', 'lumos.com', 'zluri.com',
    'sentinelone.com', 'netwrix.com', 'silverfort.com', 'miniorange.com', 'miniorange.in',
    'descope.com', 'avatier.com', 'c1.ai', 'bravurasecurity.com', 'identityautomation.com',
    'fischeridentity.com', 'securends.com', 'oleria.com', 'corma.io', 'idenhq.com', 'joinly.app',
    'ezonboard.io', 'oak.id', 'infisign.ai', 'skycloak.io', 'cyberqp.ai', 'virima.com',
    'insightrecon.com', 'sola.security', 'trio.so', 'qovery.com', 'rocket.net',
    // Regulators, standards, analysts, and trade press.
    'nist.gov', 'cisa.gov', 'hhs.gov', 'sec.gov', 'dfs.ny.gov', 'ffiec.gov',
    'pcisecuritystandards.org', 'isaca.org', 'sans.org', 'owasp.org', 'idpro.org', 'idsalliance.org',
    'cloudsecurityalliance.org', 'gartner.com', 'forrester.com', 'kuppingercole.com',
    'techtarget.com', 'csoonline.com', 'darkreading.com', 'bleepingcomputer.com', 'scworld.com',
    'zdnet.com', 'techrepublic.com', 'crn.com', 'forbes.com', 'investopedia.com',
    'wikipedia.org', 'reddit.com', 'quora.com', 'youtube.com', 'medium.com', 'github.com',
    'prnewswire.com', 'businesswire.com', 'globenewswire.com', 'einpresswire.com',
    'securityboulevard.com', 'itbrief.asia', 'njbiz.com', 'incommon.org', 'cornell.edu', 'ucsc.edu',
    // Law firms explaining the rules, independent guides, pay data, and training sites.
    'debevoise.com', 'gtlaw.com', 'startwithidentity.com', 'learn-iam.com', 'ciam.wiki',
    'nhimg.org', 'iamdevbox.com', 'guptadeepak.com', 'pamcost.com', 'rankozo.com',
    'officestackguide.com', 'paymetriclabs.com', 'itjobswatch.co.uk', 'secappslearning.com',
    'prosyllabus.com', 'brollyacademy.com', 'sailpointmasters.in',
  ],
}
