# ZenMark — Agent Rules

## Code Quality Standard

Write **top 1% production-grade code**. Every line you produce must be ship-ready, battle-tested quality. Zero bugs, zero shortcuts.

### Core Principles

- **No bugs. Period.** Think through every edge case, null check, race condition, and off-by-one error before writing a single line. If you're unsure, research first.
- **Defensive programming.** Validate all inputs, handle all error paths, and never assume data is in the expected shape.
- **No dead code.** Every import, variable, and function must be used. Remove unused code immediately.
- **No code duplication.** Extract shared logic into reusable modules. DRY is non-negotiable.
- **Type safety.** Use explicit prop types, default values, and guard clauses. Never pass `undefined` where a value is expected.

### Before Writing Code

1. **Read the existing code** thoroughly — understand patterns, conventions, and architecture before making changes.
2. **Identify all affected files** — trace the full impact of your change across the codebase.
3. **Plan edge cases** — consider empty states, error states, concurrent operations, and boundary conditions.

### While Writing Code

- Use **functional updater patterns** for state updates that depend on previous state (e.g., `setState(prev => ...)`) to avoid stale closure bugs.
- Always **clean up side effects** — remove event listeners, clear timeouts, cancel async operations on unmount.
- Use **semantic, descriptive naming** — variable and function names should explain intent without needing comments.
- Keep functions **small and focused** — each function does one thing well.
- Use **early returns** to reduce nesting and improve readability.
- Add **error boundaries** around components that can fail.
- Handle **loading, error, empty, and success states** for all async operations.

### After Writing Code

1. **Build and verify** — always run `npm run build` to confirm zero compilation errors and zero warnings.
2. **Test edge cases** — mentally walk through the user flow and verify all paths work.
3. **Review your own diff** — read through every change as if you're reviewing someone else's PR.
4. **Check for regressions** — ensure your changes don't break existing functionality.

### React-Specific Rules

- Never reference a state variable directly inside a callback that also sets that state — use the functional updater.
- Memoize expensive computations with `useMemo` and callbacks with `useCallback`.
- Always include correct dependency arrays for `useEffect`, `useMemo`, and `useCallback`.
- Never leave components importing things they don't use.
- Ensure all rendered lists have stable, unique `key` props.

### Performance

- Avoid unnecessary re-renders — use `React.memo` where appropriate.
- Don't store derived state — compute it inline or with `useMemo`.
- Lazy-load heavy components and libraries when possible.
- Avoid inline object/array creation in JSX props (causes re-renders).

### Security

- Sanitize all user inputs before rendering or storing.
- Never expose secrets, keys, or tokens in client-side code.
- Use Web Crypto API correctly — proper IV/salt generation, appropriate key derivation.
