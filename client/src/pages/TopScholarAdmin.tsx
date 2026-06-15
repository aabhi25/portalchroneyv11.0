import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { GraduationCap, Loader2, RefreshCw, Users, Database, CloudDownload, KeyRound, Power, Workflow, ArrowRight, MessageSquare } from "lucide-react";

interface TopScholarConfig {
  ragEnabled: boolean;
  uatPlainCpId: boolean;
  contentDbUrl: string;
  contentDbName: string;
  contentDbIndex: string;
  storeType: "pgvector" | "mongodb";
  apiBaseUrl: string;
  hasApiToken: boolean;
  syncMode: "sample" | "full";
  hasTokenSecret: boolean;
}

interface StudentRow {
  conversationId: string;
  studentName: string | null;
  studentId: string | null;
  cpId: string | null;
  curriculumLabel: string;
  updatedAt: string;
}

async function getJson(url: string) {
  const r = await fetch(url, { credentials: "include" });
  if (!r.ok) throw new Error("Request failed");
  return r.json();
}

async function sendJson(url: string, method: string, body: any) {
  const r = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data?.error || "Request failed");
  return data;
}

export default function TopScholarAdmin() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: config, isLoading: configLoading, isError: configError, error: configErrorObj } = useQuery<TopScholarConfig>({
    queryKey: ["/api/topscholar/config"],
    queryFn: async () => {
      const r = await fetch("/api/topscholar/config", { credentials: "include" });
      if (r.status === 403) throw new Error("FORBIDDEN");
      if (!r.ok) throw new Error("Request failed");
      return r.json();
    },
    retry: false,
  });

  const [uatPlainCpId, setUatPlainCpId] = useState(false);
  const [contentDbUrl, setContentDbUrl] = useState("");
  const [contentDbName, setContentDbName] = useState("");
  const [contentDbIndex, setContentDbIndex] = useState("");
  const [tokenSecret, setTokenSecret] = useState("");
  const [apiBaseUrl, setApiBaseUrl] = useState("");
  const [apiToken, setApiToken] = useState("");

  useEffect(() => {
    if (config) {
      setUatPlainCpId(config.uatPlainCpId);
      setContentDbUrl(config.contentDbUrl || "");
      setContentDbName(config.contentDbName || "");
      setContentDbIndex(config.contentDbIndex || "");
      setApiBaseUrl(config.apiBaseUrl || "");
    }
  }, [config]);

  // Derived: is the entered content DB URL a MongoDB connection string?
  const isMongo = /^mongodb(\+srv)?:\/\//i.test(contentDbUrl.trim());

  const saveConfig = useMutation({
    mutationFn: () =>
      sendJson("/api/topscholar/config", "PUT", {
        uatPlainCpId,
        contentDbUrl,
        contentDbName,
        contentDbIndex,
        tokenSecret: tokenSecret || undefined,
        apiBaseUrl,
        apiToken: apiToken || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/topscholar/config"] });
      setTokenSecret("");
      setApiToken("");
      toast({ title: "Configuration saved" });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const [mongoTest, setMongoTest] = useState<{ success: boolean; message: string } | null>(null);
  const testMongo = useMutation({
    mutationFn: () => sendJson("/api/topscholar/test-mongo", "POST", { contentDbUrl, contentDbName }),
    onSuccess: (data) => {
      setMongoTest(data);
      toast({ title: data.success ? "Connection OK" : "Connection failed", description: data.message, variant: data.success ? undefined : "destructive" });
    },
    onError: (e: any) => {
      setMongoTest({ success: false, message: e.message });
      toast({ title: "Connection failed", description: e.message, variant: "destructive" });
    },
  });

  const [apiTest, setApiTest] = useState<{ success: boolean; message: string } | null>(null);
  const testApi = useMutation({
    mutationFn: () => sendJson("/api/topscholar/test-content-bundle", "POST", { apiBaseUrl, apiToken: apiToken || undefined }),
    onSuccess: (data) => {
      setApiTest(data);
      toast({ title: data.success ? "Connection OK" : "Connection failed", description: data.message, variant: data.success ? undefined : "destructive" });
    },
    onError: (e: any) => {
      setApiTest({ success: false, message: e.message });
      toast({ title: "Connection failed", description: e.message, variant: "destructive" });
    },
  });

  // --- Students ---
  const { data: students } = useQuery<StudentRow[]>({
    queryKey: ["/api/topscholar/students"],
    queryFn: () => getJson("/api/topscholar/students"),
    enabled: !configError,
  });

  if (configLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
      </div>
    );
  }

  if (configError) {
    const forbidden = (configErrorObj as Error | null)?.message === "FORBIDDEN";
    return (
      <div className="p-6 max-w-2xl mx-auto">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-violet-600" /> Curriculum API
            </CardTitle>
            <CardDescription>
              {forbidden
                ? "Curriculum-mode content ingestion isn't available for this account."
                : "Couldn't load the curriculum configuration."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-gray-500">
              {forbidden
                ? "This screen is reserved for the curriculum (TopScholar) workspace. If you believe you should have access, contact your administrator."
                : "There was a problem reaching the server. This is usually temporary — please try again."}
            </p>
            {!forbidden && (
              <Button
                variant="outline"
                onClick={() => queryClient.invalidateQueries({ queryKey: ["/api/topscholar/config"] })}
                className="gap-2"
              >
                <RefreshCw className="w-4 h-4" /> Retry
              </Button>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-3 mb-2">
        <div className="p-2.5 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 shadow-lg">
          <GraduationCap className="w-6 h-6 text-white" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">TopScholar Curriculum</h1>
          <p className="text-sm text-gray-500">Curriculum-scoped AI tutor — content packages, sync, and students</p>
        </div>
      </div>

      {/* How it works */}
      <Card className="border-violet-100 bg-gradient-to-br from-violet-50/70 to-white">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Workflow className="w-5 h-5 text-violet-600" /> How it all fits together
          </CardTitle>
          <CardDescription>
            Curriculum flows from your source system into a database the chatbot can search, then students get grounded answers.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-2 lg:flex-row lg:items-stretch">
            {[
              { icon: CloudDownload, title: "Content Bundle API", body: "The source your curriculum is pulled from.", tone: "text-sky-700 bg-sky-50 border-sky-200" },
              { icon: RefreshCw, title: "Sync", body: "Fetches, chunks & embeds the content.", tone: "text-amber-700 bg-amber-50 border-amber-200" },
              { icon: Database, title: "Content Database", body: "Where embeddings live — what the chatbot reads from.", tone: "text-emerald-700 bg-emerald-50 border-emerald-200" },
              { icon: MessageSquare, title: "Student chat", body: "AI tutor quotes the matched curriculum.", tone: "text-violet-700 bg-violet-50 border-violet-200" },
            ].map((step, i, arr) => (
              <div key={step.title} className="flex items-center gap-2 lg:flex-1">
                <div className={`flex-1 rounded-lg border p-3 ${step.tone}`}>
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <step.icon className="w-4 h-4" /> {step.title}
                  </div>
                  <p className="text-xs mt-1 opacity-80">{step.body}</p>
                </div>
                {i < arr.length - 1 && (
                  <ArrowRight className="w-4 h-4 shrink-0 text-gray-300 rotate-90 lg:rotate-0" />
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* AI Tutor status */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Power className="w-5 h-5 text-violet-600" /> AI Tutor Status
          </CardTitle>
          <CardDescription>
            The curriculum tutor is always on for this account — the chatbot answers students using your synced curriculum.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 text-sm text-emerald-800">
            <Power className="w-4 h-4 shrink-0" />
            <span>Curriculum tutor is <strong>always on</strong> for this account.</span>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-dashed border-gray-200 bg-gray-50/60 p-3">
            <div>
              <Label className="text-sm font-medium flex items-center gap-2">
                Testing mode: accept plain cp_id <Badge variant="secondary" className="bg-amber-100 text-amber-700">Testing only</Badge>
              </Label>
              <p className="text-xs text-gray-400">Allows binding a curriculum via URL without a signed launch token. Leave off in production.</p>
            </div>
            <Switch checked={uatPlainCpId} onCheckedChange={setUatPlainCpId} />
          </div>
          <Button onClick={() => saveConfig.mutate()} disabled={saveConfig.isPending} className="gap-2 bg-gradient-to-r from-violet-600 to-purple-600">
            {saveConfig.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Save changes
          </Button>
        </CardContent>
      </Card>

      {/* Content Database — what the chatbot reads from */}
      <Card className="border-emerald-200">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="w-5 h-5 text-emerald-600" /> Content Database
            <Badge variant="secondary" className="bg-emerald-100 text-emerald-700">What the chatbot reads</Badge>
          </CardTitle>
          <CardDescription>
            This is the database the chatbot <strong>reads from</strong> to find and quote curriculum content while it answers students. Synced curriculum is stored here as searchable embeddings. Leave the URL blank to use the built-in local store.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label className="text-sm font-medium">Content DB URL</Label>
            <Input value={contentDbUrl} onChange={(e) => setContentDbUrl(e.target.value)} placeholder="(blank = built-in local store) · postgres://… · mongodb+srv://…" />
            <p className="text-xs text-gray-400">
              {contentDbUrl.trim() === ""
                ? "Blank uses the built-in local pgvector store — fine for testing."
                : isMongo
                  ? "Detected MongoDB Atlas — embeddings stored in the topscholar_embeddings collection via $vectorSearch."
                  : "Detected PostgreSQL/pgvector store."}
            </p>
          </div>
          {isMongo && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-4 space-y-4">
              <div className="flex items-center gap-2 text-sm font-medium text-emerald-800">
                <span>MongoDB Atlas settings</span>
                <Badge variant="secondary" className="bg-emerald-100 text-emerald-700">Vector Search</Badge>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Database name</Label>
                  <Input value={contentDbName} onChange={(e) => setContentDbName(e.target.value)} placeholder="e.g. topscholar (or leave blank to use the DB in the URL)" />
                </div>
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Vector Search index name</Label>
                  <Input value={contentDbIndex} onChange={(e) => setContentDbIndex(e.target.value)} placeholder="e.g. topscholar_vector_index" />
                </div>
              </div>
              <p className="text-xs text-emerald-700/80">
                Collection is fixed to <code>topscholar_embeddings</code>. Create an Atlas Vector Search index on the <code>embedding</code> field
                (1536 dims, cosine) with filters on <code>business_account_id</code>, <code>cp_id</code>, and <code>content_type</code>.
              </p>
              <div className="flex items-center gap-3">
                <Button type="button" variant="outline" size="sm" onClick={() => testMongo.mutate()} disabled={!contentDbUrl.trim() || testMongo.isPending} className="gap-2">
                  {testMongo.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Test Connection
                </Button>
                {mongoTest && (
                  <span className={`text-xs ${mongoTest.success ? "text-emerald-700" : "text-red-600"}`}>
                    {mongoTest.success ? "✓ " : "✗ "}{mongoTest.message}
                  </span>
                )}
              </div>
            </div>
          )}
          <Button onClick={() => saveConfig.mutate()} disabled={saveConfig.isPending} className="gap-2 bg-gradient-to-r from-violet-600 to-purple-600">
            {saveConfig.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Save changes
          </Button>
        </CardContent>
      </Card>

      {/* Content Bundle API — the ingestion source */}
      <Card className="border-sky-200">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CloudDownload className="w-5 h-5 text-sky-600" /> Content Bundle API
            <Badge variant="secondary" className="bg-sky-100 text-sky-700">Source</Badge>
          </CardTitle>
          <CardDescription>
            The external service your curriculum is <strong>pulled from</strong> during a sync. Content fetched here is chunked, embedded, and saved into the Content Database above — the chatbot never reads this API directly. Leave the URL blank to use built-in sample fixtures.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label className="text-sm font-medium">API Endpoint URL</Label>
            <Input value={apiBaseUrl} onChange={(e) => setApiBaseUrl(e.target.value)} placeholder="https://preprod.toppscholars.com/plan-and-promo/api/Plan/content-bundle (blank = sample fixtures)" />
            <p className="text-xs text-gray-400">Full endpoint URL — used exactly as entered, with no path appended.</p>
            {apiBaseUrl.trim() === "" && (
              <p className="text-xs text-amber-600">No URL set — syncs will use built-in sample fixtures instead of live curriculum.</p>
            )}
          </div>
          <div className="space-y-2">
            <Label className="text-sm font-medium">API Token (optional) {config?.hasApiToken && <Badge variant="secondary">set</Badge>}</Label>
            <Input type="password" value={apiToken} onChange={(e) => setApiToken(e.target.value)} placeholder={config?.hasApiToken ? "•••••• (leave blank to keep)" : "Bearer token — UAT has no auth"} />
          </div>
          <div className="flex items-center gap-3">
            <Button type="button" variant="outline" size="sm" onClick={() => testApi.mutate()} disabled={!apiBaseUrl.trim() || testApi.isPending} className="gap-2">
              {testApi.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Test Connection
            </Button>
            {apiTest && (
              <span className={`text-xs ${apiTest.success ? "text-emerald-700" : "text-red-600"}`}>
                {apiTest.success ? "✓ " : "✗ "}{apiTest.message}
              </span>
            )}
          </div>
          <Button onClick={() => saveConfig.mutate()} disabled={saveConfig.isPending} className="gap-2 bg-gradient-to-r from-violet-600 to-purple-600">
            {saveConfig.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Save changes
          </Button>
        </CardContent>
      </Card>

      {/* Launch security */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-violet-600" /> Launch Security
          </CardTitle>
          <CardDescription>
            The shared secret used to verify signed launch tokens from TopScholar, so only authorised student sessions can bind to a curriculum.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label className="text-sm font-medium">Launch Token Secret {config?.hasTokenSecret && <Badge variant="secondary">set</Badge>}</Label>
            <Input type="password" value={tokenSecret} onChange={(e) => setTokenSecret(e.target.value)} placeholder={config?.hasTokenSecret ? "•••••• (leave blank to keep)" : "Enter secret"} />
            <p className="text-xs text-gray-400">Leave blank to keep the existing secret. Saving a new value replaces it.</p>
          </div>
          <Button onClick={() => saveConfig.mutate()} disabled={saveConfig.isPending} className="gap-2 bg-gradient-to-r from-violet-600 to-purple-600">
            {saveConfig.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Save changes
          </Button>
        </CardContent>
      </Card>

      {/* Students */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="w-5 h-5 text-violet-600" /> Students
          </CardTitle>
          <CardDescription>Conversations bound to a curriculum, with the resolved board / medium / grade.</CardDescription>
        </CardHeader>
        <CardContent>
          {students && students.length > 0 ? (
            <div className="border rounded-lg overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-gray-50 text-gray-500">
                  <tr><th className="text-left p-2">Student</th><th className="text-left p-2">Curriculum</th><th className="text-left p-2">cp_id</th><th className="text-left p-2">Last active</th></tr>
                </thead>
                <tbody>
                  {students.map((s) => (
                    <tr key={s.conversationId} className="border-t">
                      <td className="p-2">{s.studentName || <span className="text-gray-400">Anonymous</span>}</td>
                      <td className="p-2">{s.curriculumLabel || <span className="text-gray-400">—</span>}</td>
                      <td className="p-2 font-mono">{s.cpId}</td>
                      <td className="p-2">{new Date(s.updatedAt).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-gray-400">No curriculum-bound conversations yet.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
