---
name: Buyer reefer MOQ quantities
description: Keep Fresh Produce reefer labels separate from numeric cart limits until authoritative per-product capacities exist.
---

Fresh Produce product cards and details display the minimum as one 40ft reefer. Keep cart and RFQ quantity limits tied to the product's API-supplied numeric MOQ; do not convert a reefer to MT using an assumed capacity.

**Why:** A 40ft reefer's usable load depends on the product and packing, and no authoritative per-product conversion was supplied.

**How to apply:** Change numeric cart/RFQ enforcement only when the backend or admin catalog provides an explicit product-specific quantity mapping.
