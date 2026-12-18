# AUDIT TEMPLATE JEWELER → LOGIC CRM

> Date : 2026-10-08
> Source : https://github.com/ramosHTML5Templates/jeweler-master.git
> Commit : `65d8906 First commit` — branche `main`, working tree clean
> Emplacement local : `jeweler-master/` (copie de référence, conservée)
> Projet final : `LOGIC CRM` (React + TS + Vite + Supabase) à la racine `logic crm/`

## 1. Architecture actuelle

Template **admin HTML statique** (pas de package.json, pas de build, pas de framework) :

```
jeweler-master/
├── *.html (51 pages)
├── style.css (82 Ko, thème principal)
├── css/ (bootstrap.min.css ~121 Ko, main.css, normalize, animate,
│         font-awesome, owl.carousel, meanmenu, responsive.css,
│         tabs.css, buttons.css, modals.css, alerts.css + sous-dossiers
│         par plugin : morrisjs, metisMenu, scrollbar, calendar,
│         data-table, chosen, select2, datapicker, colorpicker,
│         editor/summernote, dropzone, cropper, tree-viewer, etc.)
├── js/ (jquery 1.11.3 + bootstrap.min.js + ~30 sous-dossiers plugins
│        + main.js, plugins.js, tab.js, owl.carousel, meanmenu,
│        sticky, scrollUp, wow, payform, price-slider…)
├── js/vendor/ (modernizr-2.8.3)
├── img/ (35 entrées : logo, bijoux, produits, blog, avatars démo)
├── fonts/ (FontAwesome + Glyphicons)
├── pdf/ + pdf-viewer.html
└── README.md (Colorlib, MIT)
```

Layout type `index.html` (~1486 lignes) :
`left-sidebar-pro (#sidebar, .metismenu #menu1)` + `all-content-wrapper`
(header top `header-top-area`, `breadcome-area`) + `footer`.
Pas de routeur, navigation par liens HTML statiques.

## 2. Technologies

| Couche | Template | Cible LOGIC |
|---|---|---|
| HTML | HTML5 statique, 51 pages | React 18 + TS, React Router |
| CSS | Bootstrap 3 (~v3.3.x, `bootstrap.min.css`), `main.css`, `style.css`, `responsive.css` | Bootstrap 5 via npm + `src/styles/logic.css` adapté du template |
| JS | jQuery 1.11.3, metisMenu, mCustomScrollbar, Morris, C3/D3, Sparkline, Peity, DataTables, Chosen/Select2, Datepicker, Summernote, Dropzone, Cropper, jsTree, MaskedInput, Lobibox, FullCalendar, Mapael/jvectormap | Suppression jQuery ; Recharts ou Chart.js ; react-hook-form ; @supabase/supabase-js |
| Fonts/Icônes | Google Fonts `Play:400,700`, Font-Awesome 4, Glyphicons | Conservées (Font-Awesome → react-icons/fa ou FA6) |
| Backend | Aucun | Supabase (Postgres + Auth + RLS + Storage) |
| Build | Aucun | Vite + TypeScript |

Point d'attention : Bootstrap 3 du template ≠ Bootstrap 5 moderne. On garde le **langage visuel** (sidebar sombre, cards `breadcome`, tableaux, badges) mais on réécrit le CSS réutilisable sans dépendre de jQuery.

## 3. Composants (réutilisables dans React)

Issus de `index.html`, `data-table.html`, `static-table.html`, `buttons.html`,
`alerts.html`, `modals.html`, `tabs.html`, `basic-form-element.html`,
`advance-form-element.html`, `notifications.html`, `widgets.html`, `analytics.html` :

- Layout : sidebar collapsible, header-top (search, notifications, messages, user-menu), breadcome (titre + fil d'Ariane), footer.
- Cards/KPI : `analytics-sparkle-area`, widgets avec counterup + sparkline.
- Tables : `data-table.html` (DataTables jQuery) → modèle pour `DataTable` React ; `static-table.html` pour factures.
- Formulaires : inputs, select Chosen/Select2, datepicker, touchspin, dual-list, validation → `react-hook-form`.
- Modales/Alertes/Badges/Tabs/Accordion/Notifications (Lobibox) → `Modal`, `ConfirmDialog`, `StatusBadge`, `EmptyState`, `LoadingState`.
- Charts : Morris (`morris.css` + `js/morrisjs`), C3, Sparkline, Peity → à remplacer par Recharts (données Supabase, pas de chiffres codés en dur).
- Pages auth : `login.html`, `register.html`, `lock.html`, `password-recovery.html` → modèle visuel pour `/login` Supabase Auth.
- `pdf-viewer.html` + `js/pdf/` → base réflexion PDF devis/factures (on générera avec `jspdf` / impression CSS).

## 4. Plugins (inventaire `css/` + `js/`)

À **supprimer** : cropper, code-editor/codemirror, tinymc/summernote lourd, maps (google-map, data-maps/jvectormap/mapael), gallery/file-manager/multi-upload/dropzone (sauf logo), mailbox (3 pages), blog (2 pages), tree-view, dual-list, password-meter (remplacé par policy Supabase), calendar/fullcalendar (non requis), colorpicker, ionRangeSlider, knob, icheck, wizard, payform/e-payment/card.js (e-commerce), owl.carousel, meanmenu (mobile menu jQuery → CSS/React), wow/scrollUp/sticky, price-slider.

À **conserver l'idée** (réimplémentée sans jQuery) : metisMenu (accordion sidebar → React state), mCustomScrollbar (→ CSS overflow), DataTables (→ table React + pagination Supabase `.range()`), datepicker (→ `<input type=date>`), select2/chosen (→ `<select>` contrôlé), morris/c3/sparkline/peity (→ Recharts), notifications/Lobibox (→ toast), PDF viewer (→ génération PDF).

## 5. Pages (51 HTML)

| Garder comme modèle | Supprimer (hors scope CRM) |
|---|---|
| `index.html`, `index-1.html`, `index-2.html`, `analytics.html`, `widgets.html` → Dashboard | `product-*.html` (5) : list/edit/detail/cart/payment |
| `data-table.html`, `static-table.html` → listes Clients/Devis/Factures | `blog.html`, `blog-details.html` |
| `basic-form-element.html`, `advance-form-element.html` → formulaires | `mailbox.html`, `mailbox-view.html`, `mailbox-compose.html` |
| `buttons.html`, `alerts.html`, `modals.html`, `tabs.html`, `accordion.html`, `notifications.html` → UI kit | `google-map.html`, `data-maps.html` |
| `login.html`, `register.html`, `lock.html`, `password-recovery.html`, `404.html`, `500.html` → auth/erreurs | `file-manager.html`, `multi-upload.html`, `images-cropper.html` |
| `pdf-viewer.html` → idée PDF | `tree-view.html`, `code-editor.html`, `tinymc.html`, `x-editable.html`, `dual-list-box.html`, `password-meter.html`, `preloader.html`, `c3.html`, `bar/line/area/rounded/sparkline/peity-charts.html` (démos, on garde 1-2 patterns) |

Règle : ne jamais supprimer un CSS/JS sans vérifier dépendance (`index.html` charge ~15 CSS + modernizr ; fin de body charge jQuery + bootstrap + plugins + `main.js`).

## 6. Données fictives (à purger — PHASE 2)

- Textes Jeweler/Jewellery/Gold/Diamond/Shop (titres, `Dashboard V.1 | jeweler - Material Admin Template`).
- Faux produits bijoux (`product-list.html`, `img/` bijoux), faux prix, faux clients, faux chiffres dashboard, faux graphiques Morris, fausses commandes/paiements, faux utilisateurs/avatars, faux messages/notifications mailbox.
- Production doit démarrer à **0 client / 0 devis / 0 facture** ; seed DEV uniquement si besoin.

Commande de contrôle après nettoyage :
`rg -i "jewel|gold|diamond|shop|blog|mailbox|gallery" --glob "*.tsx" --glob "*.sql"` → 0 résultat (hors docs d'audit).

## 7. Éléments réutilisables (conservés/adaptés)

- Structure sidebar + header + breadcome + footer (`style.css` + `css/main.css` + `css/responsive.css`).
- Système cards, tableaux `.table`, badges statuts, boutons, modales, formulaires Bootstrap.
- Responsive (`meanmenu` + `responsive.css` → media queries React).
- Font-Awesome 4 (upgrade FA6/react-icons), font `Play` (ou Inter en fallback).
- Logo : à remplacer par `LOGIC` (texte + Storage `logo_url`).
- Patterns `login.html` et `data-table.html` comme maquettes.

## 8. Éléments à supprimer

Voir §4 + §5. En pratique PHASE 2 : le dossier `jeweler-master/` reste intact comme référence ; le nettoyage s'applique à la **copie adaptée** dans `src/styles/` + `public/` (on ne copie que `bootstrap`, `font-awesome`, `main.css`, `style.css` épuré, `responsive.css`). Images bijoux **non copiées**. Pages HTML non migrées (elles restent dans `jeweler-master/` archivé, non servies par Vite).

## 9. Plan de migration React (PHASE 3)

```
logic crm/                      ← racine projet LOGIC (Vite)
├── jeweler-master/             ← référence template (lecture seule, non buildée)
├── docs/TEMPLATE_AUDIT.md      ← ce fichier
├── supabase/migrations/        ← SQL versionné
├── index.html                  ← entrée Vite (thème adapté)
├── package.json (react, react-dom, react-router-dom,
│                 @supabase/supabase-js, bootstrap, jspdf…)
├── vite.config.ts / tsconfig*.json / .env.example
└── src/
    ├── app/App.tsx + routes.tsx + providers/
    ├── components/layout/ (AppLayout, Sidebar, Header, MainContent, ProtectedRoute)
    ├── components/ui/ (KpiCard, DataTable, SearchBar, FilterBar, Modal,
    │                   ConfirmDialog, StatusBadge, EmptyState, Loading/ErrorState,
    │                   Pagination, CurrencyDisplay)
    ├── pages/auth/ dashboard/ clients/ quotes/ invoices/ settings/
    ├── hooks/ services/ lib/supabase.ts types/ utils/ styles/logic.css
```

Routes : `/login`, `/dashboard`, `/clients`, `/clients/new`, `/clients/:id`,
`/quotes`, `/quotes/new`, `/quotes/:id`, `/invoices`, `/invoices/year/:year`,
`/invoices/month/:year/:month`, `/invoices/new`, `/invoices/:id`, `/settings`.
Sidebar finale : LOGIC, Tableau de bord, Clients, Devis, Suivi des factures, Paramètres.

Étapes : (1) scaffold Vite TS, (2) copier CSS épuré → `src/styles/logic.css`,
(3) `AppLayout/Sidebar/Header/ProtectedRoute`, (4) pages avec états
Loading/Empty/Error/Success/Unauthorized/NotFound, (5) `npm run dev` + test console
à chaque phase (règle §59 du prompt maître).

## 10. Plan Supabase (PHASE 4-7)

Tables : `clients`, `quotes`, `quote_items`, `invoices` (**sans `quote_id`**),
`invoice_payments`, `profiles`, `settings` — champs selon §§16-22 du prompt maître.
Relations : `clients→quotes→quote_items`, `clients→invoices→invoice_payments`.
**Jamais `quotes→invoices`.** Test critique d'indépendance §55 obligatoire.

`supabase/migrations/0001_init.sql` : tables + FK + index + contraintes
(`CHECK total >= 0`, `invoice_year/month` générés ou triggers),
numérotation `DEV-2026-0001` / `FAC-2026-0001` (séquence par année + contrainte UNIQUE),
`settings` singleton, `profiles(id=user_id FK auth.users, role ADMIN|USER)`.
`0002_rls.sql` : `ENABLE ROW LEVEL SECURITY`, policies authenticated CRUD
(ou restreintes par `role`), Storage bucket `logos` public-read.
Auth : `AuthProvider`, session persistante, `ProtectedRoute`, `VITE_SUPABASE_URL/ANON_KEY`
(jamais `service_role` côté front). KPI dashboard 100 % Supabase, base vide → 0.
PDF : `jspdf` + logo Storage, impression CSS.

Prochaine étape : PHASE 2-3 — scaffold Vite + layout LOGIC.
