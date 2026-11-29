// @vitest-environment happy-dom
// A daily report saved with no signal (components/device-draft.tsx, lib/outbox.ts): it is kept on
// the device instead of lost, the outbox panel sends it when the connection is back, and a form
// being typed survives leaving the page.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { KeptDraftNote, useDeviceDraft } from "../../src/client/components/device-draft";
import { meQuery } from "../../src/client/components/layout";
import { OutboxPanel } from "../../src/client/components/outbox-panel";
import { draftKey, OUTBOX_KEY, readOutbox } from "../../src/client/lib/outbox";

const path = "/api/orgs/org_1/projects/prj_1/daily-reports";
const isForm = (v: unknown): v is { notes: string } =>
  !!v && typeof (v as { notes?: unknown }).notes === "string";

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

function client() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
  });
  qc.setQueryData(meQuery.queryKey, { user: { id: "usr_1", email: "a@b.c" } });
  return qc;
}

function Form() {
  const [form, setForm] = useState<{ notes: string } | null>(null);
  const [msg, setMsg] = useState("");
  const draft = useDeviceDraft("daily-report", "org_1", "prj_1", form, isForm);
  return (
    <div>
      {!form && draft.kept && (
        <KeptDraftNote
          what="A daily report"
          kept={draft.kept}
          onContinue={setForm}
          onDiscard={draft.clear}
        />
      )}
      {!form && (
        <button type="button" onClick={() => setForm({ notes: "" })}>
          New
        </button>
      )}
      {form && (
        <>
          <input
            aria-label="Notes"
            value={form.notes}
            onChange={(e) => setForm({ notes: e.target.value })}
          />
          <button
            type="button"
            onClick={async () => {
              const r = await draft.saveOrQueue(
                () => fetch(path, { method: "POST" }).then(() => "ok"),
                { path, body: { notes: form.notes }, label: "Daily report, Mon Nov 30", form },
              );
              setMsg(String(r));
              setForm(null);
            }}
          >
            Save
          </button>
        </>
      )}
      <p>{msg}</p>
    </div>
  );
}

it("keeps the report on the device when the request never reaches the server", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    }),
  );
  render(
    <QueryClientProvider client={client()}>
      <Form />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByText("New"));
  fireEvent.change(screen.getByLabelText("Notes"), { target: { value: "Pulled feeders, L2" } });
  fireEvent.click(screen.getByText("Save"));
  await screen.findByText("queued");
  const items = readOutbox(localStorage);
  expect(items).toHaveLength(1);
  expect(items[0]).toMatchObject({
    userId: "usr_1",
    path,
    body: { notes: "Pulled feeders, L2" },
    draftKey: draftKey("daily-report", "usr_1", "org_1", "prj_1"),
  });
  // Queued, so the typing draft is gone: it is not offered twice.
  expect(localStorage.getItem(draftKey("daily-report", "usr_1", "org_1", "prj_1"))).toBeNull();
});

it("a form being typed survives leaving the page and is offered back", async () => {
  const qc = client();
  const first = render(
    <QueryClientProvider client={qc}>
      <Form />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByText("New"));
  fireEvent.change(screen.getByLabelText("Notes"), { target: { value: "Rain at 2" } });
  first.unmount();
  render(
    <QueryClientProvider client={qc}>
      <Form />
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByText("Continue it"));
  expect(screen.getByLabelText("Notes")).toHaveValue("Rain at 2");
});

it("the outbox panel sends what waits once online, and says so", async () => {
  localStorage.setItem(
    OUTBOX_KEY,
    JSON.stringify([
      {
        id: "a",
        userId: "usr_1",
        kind: "daily-report",
        path,
        body: { reportDate: "2026-11-30" },
        label: "Daily report, Mon Nov 30",
        page: "/orgs/org_1/projects/prj_1/daily-reports",
        draftKey: draftKey("daily-report", "usr_1", "org_1", "prj_1"),
        form: {},
        queuedAt: 1,
      },
    ]),
  );
  const fetchMock = vi.fn(async () => Response.json({ id: "dly_1" }, { status: 201 }));
  vi.stubGlobal("fetch", fetchMock);
  render(
    <QueryClientProvider client={client()}>
      <OutboxPanel userId="usr_1" />
    </QueryClientProvider>,
  );
  await screen.findByText(/went to the server/);
  const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe(path);
  expect(init.method).toBe("POST");
  expect(JSON.parse(String(init.body))).toEqual({ reportDate: "2026-11-30" });
  expect(readOutbox(localStorage)).toEqual([]);
});

it("shows a refusal with the server's words and leaves it for the user", async () => {
  localStorage.setItem(
    OUTBOX_KEY,
    JSON.stringify([
      {
        id: "a",
        userId: "usr_1",
        kind: "tm-ticket",
        path: "/api/orgs/org_1/projects/prj_1/tm-tickets",
        body: { number: 7 },
        label: "T&M ticket 7, 2026-11-30",
        page: "/orgs/org_1/projects/prj_1/tm-tickets",
        draftKey: draftKey("tm-ticket", "usr_1", "org_1", "prj_1"),
        form: {},
        queuedAt: 1,
      },
    ]),
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json(
        {
          error: {
            code: "conflict",
            message: "T&M ticket 7 already exists on this job: pick another number",
          },
        },
        { status: 409 },
      ),
    ),
  );
  render(
    <QueryClientProvider client={client()}>
      <OutboxPanel userId="usr_1" />
    </QueryClientProvider>,
  );
  await screen.findByText(/Not saved: T&M ticket 7 already exists/);
  expect(screen.getByText("Edit")).toBeInTheDocument();
  expect(screen.getByText(/The server refused what is left/)).toBeInTheDocument();
  await act(async () => {});
  await waitFor(() => expect(readOutbox(localStorage)).toHaveLength(1));
});

it("a lost connection does not read as signed out; a 401 does", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    }),
  );
  await expect(meQuery.queryFn()).rejects.toThrow(TypeError);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({ error: { code: "unauthorized", message: "Sign in" } }, { status: 401 }),
    ),
  );
  await expect(meQuery.queryFn()).resolves.toBeNull();
});
