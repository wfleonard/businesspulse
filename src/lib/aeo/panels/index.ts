import type { PanelQuestion } from '../questions'
import { aiVisibility } from './ai-visibility'
import { basementWaterproofing } from './basement-waterproofing'
import { bathroomRemodeling } from './bathroom-remodeling'
import { collisionRepair } from './collision-repair'
import { commercialCleaning } from './commercial-cleaning'
import { commercialRoofing } from './commercial-roofing'
import { dentists } from './dentists'
import { electricalContracting } from './electrical-contracting'
import { excavationSiteWork } from './excavation-site-work'
import { financialAdvisors } from './financial-advisors'
import { fireProtection } from './fire-protection'
import { generalContractors } from './general-contractors'
import { hddTrenchless } from './hdd-trenchless'
import { homeHealthcare } from './home-healthcare'
import { hvacPlumbing } from './hvac-plumbing'
import { identitySecurity } from './identity-security'
import { itMsp } from './it-msp'
import { kitchenRemodeling } from './kitchen-remodeling'
import { landscaping } from './landscaping'
import { marineServices } from './marine-services'
import { movingCompanies } from './moving-companies'
import { municipalAdvisors } from './municipal-advisors'
import { pestControl } from './pest-control'
import { poolsHotTubs } from './pools-hot-tubs'
import { religiousArt } from './religious-art'
import { residentialRoofing } from './residential-roofing'
import { siding } from './siding'
import { solarInstallers } from './solar-installers'
import { treeServices } from './tree-services'
import { webDesign } from './web-design'
import { windowsDoors } from './windows-doors'

/**
 * Canned vertical panels, kept in code as seeds. `npm run aeo:panels` writes
 * them to the aeo_panel table until a panel is edited in the dashboard
 * (/dashboard/panels); from then on the database copy is the one that counts,
 * and changing the file here has no effect on it.
 */
export type CannedPanelDefinition = {
  slug: string
  /** Shown in the request form's industry dropdown. */
  name: string
  /** Templates; slots are filled per request (see questions.ts and plan.ts). */
  questions: PanelQuestion[]
  /** Third-party listings: being cited only through one of these is "renting" the answer. */
  directoryDomains: string[]
  /** Not competitors: regulators, reference sites, trade press, manufacturers. */
  referenceDomains: string[]
}

export const CANNED_PANELS: CannedPanelDefinition[] = [
  hddTrenchless,
  commercialRoofing,
  electricalContracting,
  hvacPlumbing,
  landscaping,
  municipalAdvisors,
  poolsHotTubs,
  residentialRoofing,
  siding,
  windowsDoors,
  solarInstallers,
  generalContractors,
  kitchenRemodeling,
  bathroomRemodeling,
  basementWaterproofing,
  treeServices,
  excavationSiteWork,
  pestControl,
  fireProtection,
  commercialCleaning,
  movingCompanies,
  collisionRepair,
  marineServices,
  financialAdvisors,
  itMsp,
  identitySecurity,
  dentists,
  homeHealthcare,
  religiousArt,
  aiVisibility,
  webDesign,
]
