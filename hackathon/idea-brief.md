# Idea Brief: Carton Scanner (draft: replace every [FILL IN] with something true)

## The problem
Garment factories and exporters in India pack hundreds of cartons per shipment. Each carton must hold the right item, in one size,
in the planned quantity. Checking this by eye or on paper is slow, and one wrong piece can mean opening a sealed carton again, or a
mis-packed shipment. [FILL IN: one real example, ideally from a unit you spoke to: where, how many cartons a day, what a mistake costs them.]

## Who it is for
Packing-line operators and supervisors in apparel units and their export packing/warehouse teams. [FILL IN: the unit or town you
spoke to, e.g. a garment cluster near you.] They already use handheld barcode scanners, so no new hardware is needed.

## How it works
1. A planner picks a planning (contract, item, delivery).
2. The operator scans the outer carton, then scans every price tag with a handheld scanner.
3. The server checks each scan instantly: duplicate, wrong barcode, too many pieces, wrong size, wrong item.
   Small mistakes show a red message and scanning goes on. Size and item mismatches lock the screen until a **supervisor** enters a password,
   and the wrong piece is set aside and recorded.
4. When the count matches, the carton is saved in one all-or-nothing step, and a carton label with a barcode is printed to paste on it.
5. The report shows cartons packed, pieces, and errors for the planning (CSV download).

## Impact (what we can honestly say)
- Wrong-size and wrong-item pieces are caught at the moment of scanning, before the carton is sealed.
- Every error and every supervisor approval is recorded (who, what, when).
- Works on any computer or tablet with a browser and a USB handheld scanner (they type the code like a keyboard).
- [FILL IN: only numbers you measured, e.g. "in our test with N cartons, M errors were caught". Do not invent figures.]

## What is built
A working web app (React) on AWS: login (Cognito), API (API Gateway + Lambda), data (DynamoDB). See `build-summary.md`.
Live: [FILL IN URL]    Code: [FILL IN GitHub URL]
