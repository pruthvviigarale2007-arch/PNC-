import { Database, KeyRound, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function SupabaseSetupScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <Card className="w-full max-w-xl border-border">
        <CardHeader className="space-y-2 border-b border-border pb-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary font-mono text-xs font-bold text-primary-foreground">
              PNC
            </div>
            <div>
              <CardTitle className="text-base">PNC – Personal Next Chapter</CardTitle>
              <CardDescription>
                Build Yourself. Track Your Progress. Become Better.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 pt-5 text-sm">
          <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
            Supabase environment variables are not configured yet. Connect your Supabase project to enable authentication and persistent PostgreSQL storage.
          </div>

          <div className="space-y-3">
            <div className="flex gap-3">
              <Database className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div>
                <p className="font-medium text-foreground">1. Run Database Migration</p>
                <p className="text-xs text-muted-foreground">
                  Execute <code className="rounded bg-secondary px-1 py-0.5 font-mono text-[11px]">supabase/migrations/0001_initial_schema.sql</code> in your Supabase SQL Editor to create all 22+ tables, RLS policies, and seed achievements.
                </p>
              </div>
            </div>

            <div className="flex gap-3">
              <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div>
                <p className="font-medium text-foreground">2. Configure .env</p>
                <p className="text-xs text-muted-foreground">
                  Copy <code className="rounded bg-secondary px-1 py-0.5 font-mono text-[11px]">.env.example</code> to <code className="rounded bg-secondary px-1 py-0.5 font-mono text-[11px]">.env</code> and set <code className="rounded bg-secondary px-1 py-0.5 font-mono text-[11px]">VITE_SUPABASE_URL</code> and <code className="rounded bg-secondary px-1 py-0.5 font-mono text-[11px]">VITE_SUPABASE_ANON_KEY</code>.
                </p>
              </div>
            </div>

            <div className="flex gap-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div>
                <p className="font-medium text-foreground">3. Restart Dev Server</p>
                <p className="text-xs text-muted-foreground">
                  Restart <code className="rounded bg-secondary px-1 py-0.5 font-mono text-[11px]">npm run dev</code> after saving <code className="rounded bg-secondary px-1 py-0.5 font-mono text-[11px]">.env</code>. Never expose your service role key in frontend code.
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
