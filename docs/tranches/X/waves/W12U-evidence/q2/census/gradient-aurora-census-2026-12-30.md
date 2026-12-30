# Gradient-aurora census, re-run at `@mkbabb/glass-ui` **11.4.1** (dated addendum, 2026-12-30)

**Beside**: `docs/tranches/X/waves/W6-glass-ask-gradient-aurora.md` (glass **7.0.0**) and its addenda through `gradient-aurora-census-2026-12-04.md` (11.1.4). All are immutable (E-3). Written because value.js moved from glass 11.1.4 to 11.4.1, and the machine oracle (`e2e/smoke/views/gradient.spec.ts`, "gradient selector aurora") binds the census to the installed version.

## The census at 11.4.1 (same procedure as the letter's §2)

- ⟨`node -e 'const p=require("./node_modules/@mkbabb/glass-ui/package.json");console.log(p.version, Object.keys(p.exports).length)'`⟩ → `11.4.1 75` (`@mkbabb/glass-ui` **11.4.1**, 75 published export keys; added since 11.1.4: `./accordion`, `./alert`, `./dot-ring`, `./skeleton`, `./text-mark`; none removed).
- ⟨`shasum -a 256 node_modules/@mkbabb/glass-ui/dist/components/aurora/index.d.ts`⟩ → `c55cf9f8618e3627d3d19c77f655f50c0e4a2e3f792bd275a6141568bd0b1c3c`, unchanged from 11.1.0.
- The strip-scale name pattern over `…/aurora/index.d.ts` → **0**, and over the 75 export keys → **0**.
- ⟨`grep -rhoE '@keyframes [a-zA-Z0-9_-]*aurora[a-zA-Z0-9_-]*' node_modules/@mkbabb/glass-ui/dist | sort -u`⟩ → **2**: `aurora-ground-in-20d998b7` and `aurora-root-in-20d998b7`, the static ground's and the root's one-shot opacity arrivals. Neither is a motion a ramp composes, and neither matches the strip-scale pattern.
- `Aurora` · `useAurora` · `createAurora` · `paletteToCssGradient` · `auroraFallbackGround`: every census row is still published.

## Reading

The aurora's published surface did not move between 11.1.4 and 11.4.1; its field now takes a new config over frames. L3 stands: no published primitive fits the rail, the ramp carries no local animation species, and nothing new is asked.
