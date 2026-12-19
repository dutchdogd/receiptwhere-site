---
module: 2
title: "From documents to usable information"
summary: "Understand how Transaction Document Intelligence turns a document into structured data, and why extracted data must always be checkable against the original."
article_title: "From picture to record"
video: "/course/beyond-the-receipt/module-2.mp4"
video_seconds: 55
---

## Learning goal

Understand how Transaction Document Intelligence turns a document into structured data, and why extracted data must always be checkable against the original.

## From picture to record

A photo of a receipt is useful to a person but useless to a spreadsheet. A computer can only total, sort and compare what it can read as data: a date as a date, an amount as a number, a merchant as a name. Turning documents into that kind of data is the job of what this course calls **Transaction Document Intelligence (TDI)**:

> A system that interprets transaction documents and translates their contents into structured information that other systems can use.

TDI works in steps. Each step can go wrong, so each one has a check.

1. **Read the text.** Optical character recognition (OCR) turns the image into characters. Faded thermal paper, creases and glare cause misreads: a 6 becomes an 8, a 4 becomes a 1.
2. **Understand the layout.** Which text is the merchant name, which column is the price, where the line items stop and the totals begin.
3. **Classify the document.** Receipt, invoice, bill, credit note or payment confirmation (Module 1). The type decides what the numbers mean.
4. **Extract the fields.** Merchant, date, currency, line items, subtotal, tax, tip, total, payment method.
5. **Validate.** The document checks itself: line items should add up to the subtotal, and subtotal plus tax plus tip should equal the total. A date in the future, or a currency that does not match the country, is a warning.
6. **Score confidence.** Each field gets a confidence level. A clean, printed total is high confidence; a smudged handwritten tip is low.
7. **Ask a person when it matters.** Low-confidence or failed checks go to a human. Good systems ask about a few documents, not all of them.

**Confidence is not certainty.** Some errors pass every internal check. If the date is misread, the receipt still adds up. Those errors are caught later, when the document is matched to the bank statement (Module 4). That is why matching is not an extra step; it is part of verification.

**Watch for formats.** 04/03/2026 is April 3 in the United States and 4 March in Canada and most of Europe. "1.250,00" is one thousand two hundred fifty in many countries. A good system reads the country and currency before it reads the numbers.

Once each document is a record, a pile becomes a table: searchable by merchant, sortable by date, and totals by month, card or job take seconds.

## Practical example: the Corner Hardware receipt

Maya's receipt from March 14 is slightly faded. The extracted record comes back like this:

| Field | On the receipt | Extracted | Check result |
| --- | --- | --- | --- |
| Merchant | Corner Hardware | Corner Hardware | OK |
| Date | 2026-03-14 | 2026-03-11 | Passes internal checks; caught only by matching |
| Caulk | 4 @ $6.79 = $27.16 | 1 @ $6.79 = $6.79 | Lines total $37.01, subtotal says $57.38: **flagged** |
| Subtotal | $57.38 | $57.38 | OK |
| Sales tax | $5.80 | $5.80 | OK |
| Total | $63.18 | $68.18 | Subtotal + tax = $63.18, not $68.18: **flagged** |
| Payment | Visa •••• 4417 | Visa •••• 4417 | OK |

Two of three errors are caught by arithmetic. The third, the date, survives until the record is matched to her card statement, which shows a $63.18 charge on March 14, not March 11.

## Exercise: original versus extracted

Pick one receipt with at least four line items. Write down the extracted record by hand, or use any scanning app. Then check: do the lines add up to the subtotal? Does subtotal plus tax and tip equal the total? Do the date, merchant and card match your bank or card statement?

**Sample answer:** most learners find that totals and merchants come through well, and that errors cluster in quantities, tips, faded dates and line descriptions such as abbreviations ("CLK WHT 10OZ" for white caulk). The arithmetic checks catch most number errors; only the statement catches a wrong date.

## Key takeaway

Once the information is structured, it can be searched, analyzed, compared and used by other applications, but only data that can be traced to the original document can be trusted.

## How ReceiptWhere helps

ReceiptWhere is built on Transaction Document Intelligence. It reads each document, including foreign receipts in other languages and currencies, checks that the amounts add up, and keeps the original beside every record. ReceiptWhere Match (coming soon) adds the statement check that catches what arithmetic cannot.
