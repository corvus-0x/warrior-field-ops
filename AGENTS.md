<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Architecture Patterns and Constraints

1. **Route Handlers**: Follow the standard pattern: `parse -> authorize -> call service in lib/services -> respond`.
2. **Thin Handlers**: Keep route handlers thin. Do NOT put business logic or direct Prisma access in route handlers.
3. **Mutations vs Actions**: Domain mutations MUST use REST route handlers. Server actions are restricted ONLY to auth sign-in and invite forms.
4. **Error Envelopes**: All error responses must use the envelope format: `{ error: { code, message } }`.
5. **Validation**: All route handler inputs MUST be validated with Zod.
