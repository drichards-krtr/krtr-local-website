# Chamber commercial integration — November 29, 2026

Implemented after Dan expanded Chunk 6B. This integrates Chamber Highlights with
existing customers, opportunities, catalogue, quotes, signatures, monthly/annual invoices,
verified collections and commission. It is separate from P06 Calendar banners and
P11 editorial Events coverage. No Stripe checkout is enabled early.

## Approved terms

CH1: $50 per month per district, twelve full consecutive calendar months. Start
on the first of any month and end on the last day of month twelve. December 1,
2026 ends November 30, 2027, regardless of 365/366 elapsed days. Each district is
a separate priced quote line; one agreement can bundle its districts into each
invoice. The proposal selects monthly (twelve invoices) or annual (one invoice)
billing, consistently across its Chamber district lines. Do not mix Chamber lines with other products or other Chamber
accounts in one quote. No district-wide exclusive Chamber inventory is invented.

The annual commitment is $600 per district before configured tax. With monthly billing, tax is
rounded per monthly district line, then multiplied by twelve for the annual total.
With annual billing, tax is rounded per annual district line once. In either case,
the generated invoices exactly sum to the frozen quote. Tax must be explicitly configured by a
scoped manager/owner, including a deliberate zero rate. Test tax is separate.

Signature creates the chosen twelve monthly invoices or one annual invoice. It creates no payable annual
commission or exclusive ad inventory units. Each verified full invoice collection
earns the ordinary 30% of that invoice's advertising, excluding tax and before
processor fees, attributed to the original signed-sale seller. Owner movement and
employee payroll controls continue using the existing immutable allocation ledger.
TEST agreements never create payable allocations. Additional/partial/unexpected
collections are recorded truthfully and require manager reconciliation; they
cannot activate coverage or duplicate commission. Refund facts disable payment
eligibility without silently clawing back earned commission.

## Activation and monthly suspension

Monthly coverage needs the signed term, fully cleared initial month, and fully
cleared current month, with no refund or payment-review block. Subsequent payments
must clear ahead of the first. Unpaid coverage is suspended at the month boundary;
late clearance resumes within the original term and never extends its end date.
Annual coverage requires the signed term and full cleared annual invoice; it
remains eligible through the fixed term end without artificial monthly arrears.
A received/deposited check is not clearance. The ordinary manager-verified check
workflow applies to monthly invoices. The provider-neutral adapter accepts the
monthly invoice type and matching test/live mode; Stripe remains Chunk 9.

Sales evaluates current entitlement and sends versioned, dated coverage through
the CMS API. CMS stores a sales-managed flag, start and paid-through limit. Public
labels and NRCS catalog eligibility check those dates themselves, so a stale active
flag cannot carry an unpaid month forward. Ordinary Chamber admin saves cannot
change managed coverage flags or dates. Account details/master status remain
administrative; a disabled account suppresses highlights.

`/api/jobs/chamber-coverage` runs every five minutes with the existing Production
CRON_SECRET. Its CMS writes refuse redirects and use the existing dedicated
Chamber credential. The observed scheduled run provisioned the goodwill dates.
Manual check actions also refresh eligibility after saving facts. API failures
do not roll back verified money; the UI says the facts were saved and refresh is
pending. Snapshot sequence numbers prevent old/concurrent responses overwriting
newer coverage. Existing 60-second public ISR plus regeneration remains a cache
fallback; this is not an instant emergency push guarantee.

## Existing La Porte City arrangement

CMS Chamber ID: `8ace17ca-1f2c-4b77-a8e5-b2279a857253`. Linked Sales customer:
`85a09a46-27f6-43ae-92f2-5d64889a27b9`, using its existing owner-assigned DLPC
Calendar Highlights opportunity `bf25052a-392e-494b-8c4b-f21189bb53e5`. The
existing opportunity's district and explicit Chamber/member-calendar business
goal verified the association; display name is never used as a runtime identity.
No duplicate customer was created and existing opportunity stage was preserved.

Owner goodwill record `c3c6af0e-94fc-4fb2-93ee-ba5ff4237aaa`: December 1, 2026
at 00:00 Central through January 1, 2027 at 00:00 Central (exclusive end;
2027-01-01T06:00:00Z). Reason records the verbal commitment, board meeting delay
and outstanding paperwork/payment. No signature, invoice, payment, commission or
Won transition was fabricated. The future start and expiry are already provisioned
in CMS, so goodwill does not depend on a job firing exactly at either midnight.

Prepared draft: `7ded955f-ba04-4fd9-b0be-304b51913cf3`, December 1, 2026 through
November 30, 2027, $600 annual advertising before tax, $50 monthly before tax. It
remains unsigned and unsent. Live DLPC tax is unconfigured, so final monthly/annual
totals remain explicitly unconfigured and publication/signing is blocked. Dan must
choose the live tax treatment under Commercial settings, then recalculate this
draft. Do not assume zero, borrow TEST tax or backdate a signature/payment.

## Staff/customer workflow

1. Create/select the actual customer and district opportunity.
2. Owner or fully scoped manager links the stable CMS Chamber ID to the customer
   in Chamber administration. Shared/private account authority remains unchanged.
3. Create a CH1 quote from the customer/opportunity. Choose the linked Chamber,
   one line per district, exact annual calendar dates and the proposal billing
   frequency. The selection is frozen in the signed version. A pipeline opportunity
   is required so verified signing/payment drive the correct pipeline record.
4. Review/send the quote. The client signs digitally, or staff uploads the actual
   signed paper PDF through the existing workflow. Never use a verbal agreement
   as paper/digital signature evidence. Signing moves to awaiting initial payment.
5. Record check receipt/deposit and scoped manager clearance, or later verified
   provider capture. Initial clearance marks the opportunity Won.
6. Review Chamber sales & monthly status (`/chamber-sales`), agreements/invoices,
   Finance and the ordinary allocation ledger. Monthly status/term-end review is
   separate from closing the original sale in the pipeline. Renew through a new
   opportunity/quote/term; overlapping signed district terms are rejected.

Ordinary sellers can quote their authorized customers without receiving private
Chamber administration access. Owner/scoped-manager admin policy is unchanged.
Production links reject TEST customers. The owner can create an isolated TEST
Chamber reference on a TEST customer's new-quote screen. It creates no CMS account
and can never enter production sync. Test quotes/checks/provider events remain
mode-separated and create no live payout.

Existing original-sale 30% collections/owner/payroll handling is integrated. Monthly
Chamber takeover/cancellation/refund reconciliation administration and richer
renewal notifications remain operations work in Chunk 8; no automatic new 5%
takeover allocation is invented for an unpaid annual balance.

NRCS administration remains enabled pending explicit retirement approval. Its
event assignment/publication and public rendering remain intact. NRCS was not
redeployed, and unrelated monorepo deployment filters remain unchanged.


## Proposal billing choice release

Added at Dan's request after the initial monthly release. Monthly remains the
default for existing drafts and historical quotes. Edit the draft and choose
**Chamber proposal billing → Annual** to calculate a new version with one annual
invoice. No existing quote, signature, payment or goodwill record is silently
converted. Annual is $600 per district before tax at the current $50 monthly rate,
with no invented annual discount. The term is still twelve full calendar months.

Annual full collection earns $180 per district at the ordinary 30% rate. Pending
payment earns nothing. TEST annual invoices remain isolated. Monthly and annual
quotes cannot be combined within one Chamber proposal. Accepted/signed terms
cannot be changed through the draft editor.
