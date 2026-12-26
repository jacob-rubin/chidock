# Rental data and scanner permissions

Before submission, keep evidence of rights for both the live station data and the scanner handoff. [Apple 5.2.1 and 5.2.2](https://developer.apple.com/app-store/review/guidelines/#intellectual-property) cover protected material, misleading metadata and authorization to use third-party services. Be ready to provide that authorization to App Review.

## What the published terms establish

- [Divvy System Data](https://divvybikes.com/system-data) links the [Data License Agreement](https://divvybikes.com/data-license-agreement) alongside monthly trip history. The agreement describes system data broadly. It allows inclusion in products, restricts standalone redistribution and extraction, bars implied endorsement and requires written permission for covered names and marks. It identifies the City of Chicago as owner of the Divvy name and logo.
- ChiDock uses the separately listed [live station feeds](../DIVVY_API.md). Chicago GBFS 2.3 system metadata listed no license ID, license URL, brand terms or service terms when checked on 2026-12-26. [GBFS 2.3](https://github.com/MobilityData/gbfs/blob/v2.3/gbfs.md#licensing) recommends publishing a license. Public access alone leaves the scope of permission unresolved. Confirm whether the agreement covers live use and whether separate scanner terms apply.

## Owner request draft (unsent)

**Subject** — Permission for ChiDock to use Chicago live station data and the iOS rental link

Hello,

I develop ChiDock, an independent iPhone app that helps Chicago riders find bikes and open docks. Could you confirm which terms apply to these uses and provide written authorization for App Store distribution, or direct me to the appropriate City and operator contacts?

- Our server periodically reads Chicago GBFS 2.3 station_information and station_status, stores a current snapshot and uses it to show station names, locations, availability and trip recommendations through our app and its API.
- When a rider taps “Open rental app,” we open the iOS scanner link published in the station feed without adding trip details. The operator handles rentals and payments.

Does the Data License Agreement linked with monthly trip history cover this live use? Please specify any polling, caching, display, attribution or linking conditions. We use neutral wording and make no claim of affiliation. If attribution requires a name or mark, please provide approved wording and written permission from its owner for the app, website and App Store listing.

May I share your confirmation with Apple if requested?

Thank you,
[Owner name and contact]

## Human checks

- Confirm the terms with the operator and City, retain dated evidence privately and resolve any conditions before release.
- Check the final app, artwork, screenshots, store metadata, keywords, support and privacy pages for unsupported marks or affiliation claims. Verify App Store Connect content rights against the permissions obtained.
- Verify the scanner on an iPhone with and without the rental app installed. Confirm the observed behavior matches the published copy.
