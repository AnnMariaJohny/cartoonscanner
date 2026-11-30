# Demo video script (target 2:40, hard limit 3:00)

Record the screen of the live AWS URL. Practise once. Keep a scanner or just type the barcodes.

| Time | Show | Say (edit to your own words) |
|---|---|---|
| 0:00 to 0:25 | Title, then a photo or sketch of cartons | The problem: packing the wrong size or item in a carton is expensive to find later. [Your real example] |
| 0:25 to 0:40 | Slide: who it helps | Operators and supervisors in Indian garment units. They already have handheld scanners. |
| 0:40 to 1:00 | Login, planning list | Login is Amazon Cognito. Choose a planning: contract, item, delivery. |
| 1:00 to 1:25 | Scan outer carton, then 3 price tags | Each scan is checked on the server in real time (beep and green flash). |
| 1:25 to 2:00 | Scan a duplicate, then `...X` size mismatch, supervisor approves | Simple errors show a bar. A size or item mismatch locks the screen until a supervisor approves, and the wrong piece is recorded. |
| 2:00 to 2:20 | Save carton, label opens, report | One all-or-nothing save. Label with barcode. Report shows packed cartons and errors. |
| 2:20 to 2:50 | Architecture slide (Amplify, Cognito, API Gateway, Lambda, DynamoDB) | Fully serverless on AWS; why each service; tests and idempotent save. |
| 2:50 to 3:00 | Closing | Why it matters: fewer mis-packed cartons, a record of every error. |
