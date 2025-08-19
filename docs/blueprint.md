# **App Name**: JU Polymers PWA

## Core Features:

- Order Form: A form for creating or editing customer orders with fields for customer details, board specifications (type, thickness, size, lamination, design, quantity), and special notes. Dynamically show/hide relevant options based on selection. Fill the form with test data with the tap of a button.
- Order Management: Screens to manage active (editable) and past (read-only) orders. Include action buttons to view details, edit, change status, and cancel orders. Display confirmation messages on completing actions.
- Dashboard: A dashboard with stat cards for total active orders, total active quantity, orders completed this month, and orders completed this year. Include a drill-down interactive pie chart for active order quantity breakdown by board type, thickness and size, with breadcrumb navigation.
- Breakdown Screens: Dedicated screens for tabular breakdown of active quantity, completed this month, and completed this year data, by board type, thickness, and size.
- Settings Screen: Settings screen to allow users to configure Theme (light/dark, customizable options), Order Form Options (editable lists for dropdown items), and Uploads (Product Catalog, Bank Account Details). Store the theme preference on firebase.
- Share Screen: A share screen to use the Web Share API to share Product Catalog or Bank Details, with buttons disabled if documents haven't been uploaded.
- PWA & Offline Capability: PWA and Offline Capability: Utilize service workers for offline access and caching assets.

## Style Guidelines:

- Primary color: #306BAC (a moderately saturated blue, evoking professionalism and trustworthiness).
- Background color: #E6EBF2 (a very lightly saturated, bright shade of the primary, making it suitable for a light color scheme).
- Accent color: #AC306B (a moderately saturated red-violet analogous to the primary, but distinctly different).
- Body font: 'PT Sans', a humanist sans-serif with a balance of modernity and approachability.
- Headline font: 'Space Grotesk', a proportional sans-serif with a computerized, techy, scientific feel. Use Space Grotesk for headings and PT Sans for body text.
- Use modern, line-based icons for a clean and professional look.
- Mobile-first design with a sticky header (logo + tab-based nav on mobile).  Display a contact-info image in a static footer.