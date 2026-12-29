# ChiDock navigation EULA review

**Draft only. No approval, acceptance or publication.** The offline Navigation notice in Settings is informational. It does not put an agreement in place. Keep release review open until the owner verifies the applicable license in each storefront.

## Why a custom agreement

The [Apple Developer Program License Agreement](https://developer.apple.com/support/terms/apple-developer-program-license-agreement/) §3.3.3 F(iii) requires the specific notice in clause 11 for real-time navigation using location APIs, including sensor-based guidance. [Trip tracking](../../mobile/src/hooks/useTripController.ts) supplies fresh positions and the [trip screen](../../mobile/src/screens/trip/TripScreen.tsx) updates progress and distance to the next instruction. Treat this as covered even when riders can open Apple Maps.

[Apple’s standard EULA](https://www.apple.com/legal/internet-services/itunes/dev/stdeula/) §c discusses location accuracy generally and lacks the prescribed notice. Schedule 1 §3.2 makes that standard agreement the default. A custom EULA replaces it where selected, so submitting only the warning would omit required terms.

Clauses 1–10 below follow Schedule 1 Exhibit B and [Apple’s minimum terms](https://www.apple.com/legal/internet-services/itunes/dev/minterms/) in order. Exhibit B also covers Legacy Contacts and Volume Content Terms. Clause 5 includes privacy claims as specified on the standalone page.

## Proposed plain text for legal review

```text
ChiDock End User License Agreement

1. Parties
You and the developer identified in clause 8 (“we”) agree that this agreement is solely between you and us. Apple is not a party. We alone are responsible for ChiDock and its content.

2. License
We grant you a nontransferable license to use ChiDock on Apple-branded products you own or control, subject to the Usage Rules in the Apple Media Services Terms and Conditions. Other accounts associated with the purchaser may also acquire, access and use ChiDock through Family Sharing, volume purchasing or Legacy Contacts as Apple permits. These rules must be read consistently with those Apple terms and the applicable Volume Content Terms.

3. Maintenance and support
We alone provide any maintenance and support required by this agreement or applicable law. You and we acknowledge that Apple has no obligation to maintain or support ChiDock.

4. Warranties
We alone are responsible for all express and implied warranties that have not been effectively disclaimed. If ChiDock fails to meet an applicable warranty, you may notify Apple and Apple will refund the purchase price of ChiDock to you. To the fullest extent allowed by law, Apple has no further warranty obligation and we alone bear all other claims, losses, liabilities, damages, costs and expenses arising from that failure.

5. Product claims
You and we acknowledge that we alone are responsible for addressing claims by you or others concerning ChiDock or your possession or use of it. Apple has no such responsibility. This includes product liability, legal or regulatory noncompliance, and claims under consumer protection, privacy or similar laws. Nothing here limits our liability or your rights beyond what applicable law allows.

6. Intellectual property
You and we acknowledge that if a third party claims ChiDock or your possession or use of it infringes its intellectual property, we alone must investigate, defend, settle and discharge the claim. Apple has no such duty.

7. Legal compliance
You represent and warrant that you are outside any country or region under a U.S. government embargo or designated by that government as supporting terrorism. You also represent and warrant that you are on no U.S. government list of restricted or prohibited parties.

8. Developer and contact information
Direct questions, complaints and claims about ChiDock to the developer.
[LEGAL NAME]
[COMPLETE POSTAL ADDRESS]
[TELEPHONE NUMBER]
[EMAIL ADDRESS]

9. Third-party terms
You must comply with applicable third-party agreements when using ChiDock, including any applicable terms for maps and wireless data services.

10. Third-party beneficiaries
You and we agree that Apple and its subsidiaries are third-party beneficiaries of this agreement. When you accept it, Apple gains the right to enforce it against you as a third-party beneficiary and is deemed to have accepted that right.

11. Navigation notice
YOUR USE OF THIS REAL TIME ROUTE GUIDANCE APPLICATION IS AT YOUR SOLE RISK. LOCATION DATA MAY NOT BE ACCURATE.
```

## Human steps before release

- [ ] The account owner and counsel should check the signed agreement, applicable schedules (including Schedule 2 §4.2 and Exhibit D if applicable), existing license settings and distribution territories. Reconcile existing obligations before replacing any terms.
- [ ] Replace all four brackets with verified public developer details. Have counsel approve the full text, including usage rules, warranties, support, mandatory local rights, translations and any additional terms needed in each market. Verify clause 11 verbatim against the current location provision and Settings.
- [ ] After approval, an authorized person should follow [Apple’s App Store Connect instructions](https://developer.apple.com/help/app-store-connect/manage-app-information/provide-a-custom-license-agreement/). Open Apps → ChiDock → General → App Information → General Information → License Agreement → Edit. Choose the custom EULA option. Enter the complete approved agreement as plain text with line breaks, including all approved translations in the same field. Exclude Markdown, review notes and placeholders.
- [ ] Select every approved country or region where ChiDock is offered. Resolve any gaps before distribution. Choose Done, then Save. Reopen the record and verify the text, notice and territory selection against approval. Check the license link and contents on each available storefront when visible. Record the approved version, date and coverage and repeat before adding markets.
