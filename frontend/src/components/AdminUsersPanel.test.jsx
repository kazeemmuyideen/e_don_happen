import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AdminUsersPanel from "./AdminUsersPanel.jsx";
import { api } from "../lib/api.js";

vi.mock("../lib/api.js", () => ({ api: vi.fn() }));

const summary = {
  total: 12,
  newLast7Days: 4,
  activeLast7Days: 7,
  byRole: [
    { key: "resident", count: 9 },
    { key: "moderator", count: 2 },
    { key: "super_admin", count: 1 },
  ],
  byStatus: [
    { key: "active", count: 10 },
    { key: "suspended", count: 1 },
    { key: "banned", count: 1 },
  ],
};

const communities = [
  {
    id: "c1",
    name: "Yaba Neighbourhood Watch",
    status: "active",
    plan: "standard",
  },
];

const list = {
  total: 1,
  limit: 20,
  offset: 0,
  items: [
    {
      id: "u1",
      phone: "+2348000000001",
      displayName: "Ada Demo",
      role: "resident",
      accountStatus: "active",
      createdAt: "2026-01-01T00:00:00Z",
      lastLoginAt: "2026-01-03T00:00:00Z",
    },
  ],
};

const detail = {
  ...list.items[0],
  language: "en",
  updatedAt: "2026-01-02T00:00:00Z",
  nationalAreas: [{ stateCode: "24", lgaId: "24-11", lgaName: "Ikeja" }],
  lgas: ["Ikeja"],
  verifiedReports: 10,
  trustedContributor: true,
  totalReports: 12,
  notificationSubscriptions: 4,
  confirmations: 3,
  sosRequests: 1,
  community: null,
  restriction: null,
  auditHistory: [
    {
      id: "audit-1",
      action: "identity.suspend",
      actorName: "Kemi Admin",
      timestamp: "2026-01-04T00:00:00Z",
      reason: "Repeated spam",
    },
  ],
  recentReports: [
    {
      id: "report-1",
      category: "traffic",
      state: "unverified",
      submittedAt: "2026-01-03T00:00:00Z",
      areaName: "Yaba",
      description: "Slow traffic near the market",
    },
  ],
};

function mockApi(result = detail) {
  api.mockImplementation((path, options) => {
    if (path === "/admin/users/summary") return Promise.resolve(summary);
    if (path.startsWith("/admin/users?")) return Promise.resolve(list);
    if (path === "/admin/users/u1") return Promise.resolve(result);
    if (path === "/communities") return Promise.resolve(communities);
    if (path === "/auth/suspend") return Promise.resolve({});
    if (path === "/auth/assign-responder" || path === "/auth/assign-community-admin")
      return Promise.resolve({});
    throw new Error(`Unexpected request: ${path} ${options?.method || "GET"}`);
  });
}

describe("AdminUsersPanel", () => {
  beforeEach(() => {
    api.mockReset();
    mockApi();
    vi.spyOn(window, "confirm").mockReturnValue(true);
  });

  it("lists users and shows account detail with activity", async () => {
    const user = userEvent.setup();
    render(
      <AdminUsersPanel profile={{ id: "admin-1", role: "super_admin" }} />,
    );

    expect(await screen.findByText("Ada Demo")).toBeInTheDocument();
    expect(screen.getByText("Total users")).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /ada demo/i }));

    expect(
      await screen.findByRole("heading", { name: "Ada Demo" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("+2348000000001").length).toBeGreaterThan(0);
    expect(screen.getByText("Verified reports")).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
    expect(screen.getAllByText("Ikeja").length).toBeGreaterThan(0);
    expect(screen.getByText("u1")).toBeInTheDocument();
    expect(screen.getByText("Recent reports")).toBeInTheDocument();
    expect(
      screen.getByText("Slow traffic near the market"),
    ).toBeInTheDocument();
    expect(screen.getByText("Account history")).toBeInTheDocument();
    expect(screen.getByText(/Kemi Admin/)).toBeInTheDocument();
    expect(screen.queryByText("metadata")).not.toBeInTheDocument();
  });

  it("loads notification deliveries for the selected account", async () => {
    const user = userEvent.setup();
    mockApi();
    const base = api.getMockImplementation();
    api.mockImplementation((path, options) => {
      if (path === "/notifications/deliveries/user/u1")
        return Promise.resolve([
          {
            id: "del-1",
            deliveryState: "delivered",
            channel: "push",
            provider: "web-push",
            attempt: 2,
            payload: { title: "Flood alert" },
            createdAt: "2026-01-05T00:00:00Z",
          },
        ]);
      return base(path, options);
    });
    render(
      <AdminUsersPanel profile={{ id: "admin-1", role: "super_admin" }} />,
    );

    await screen.findByText("Ada Demo");
    await user.click(screen.getByRole("button", { name: /ada demo/i }));
    await user.click(
      await screen.findByRole("button", { name: "Load deliveries" }),
    );

    expect(await screen.findByText("Flood alert")).toBeInTheDocument();
    expect(screen.getByText(/web-push/)).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith("/notifications/deliveries/user/u1");
  });

  it("shows restriction reason and date", async () => {
    mockApi({
      ...detail,
      accountStatus: "suspended",
      restriction: {
        reason: "Repeated spam",
        since: "2026-01-04T00:00:00Z",
      },
      auditHistory: [],
    });
    const user = userEvent.setup();
    render(
      <AdminUsersPanel profile={{ id: "admin-1", role: "super_admin" }} />,
    );

    await screen.findByText("Ada Demo");
    await user.click(screen.getByRole("button", { name: /ada demo/i }));

    expect(await screen.findByText(/suspended since/i)).toBeInTheDocument();
    expect(screen.getByText("Repeated spam")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /reactivate account/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /suspend account/i }),
    ).not.toBeInTheDocument();
  });

  it("sends search, filters, and account actions to the API", async () => {
    const user = userEvent.setup();
    render(
      <AdminUsersPanel profile={{ id: "admin-1", role: "super_admin" }} />,
    );

    await screen.findByText("Ada Demo");
    await user.type(
      screen.getByLabelText(/search by name or phone/i),
      "+2348000000001",
    );
    await user.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.stringContaining("search=%2B2348000000001"),
      ),
    );

    await user.selectOptions(
      screen.getByRole("combobox", { name: "Role" }),
      "resident",
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.stringContaining("role=resident"),
      ),
    );

    await user.click(screen.getByRole("button", { name: /ada demo/i }));
    await screen.findByLabelText(/reason for suspension or ban/i);
    await user.type(
      screen.getByLabelText(/reason for suspension or ban/i),
      "Spam reports",
    );
    await user.click(screen.getByRole("button", { name: /suspend account/i }));

    await waitFor(() =>
      expect(api).toHaveBeenCalledWith("/auth/suspend", {
        method: "POST",
        body: { userId: "u1", reason: "Spam reports" },
      }),
    );
    expect(window.confirm).toHaveBeenCalled();
  });

  it("assigns a community responder or admin with a selected community", async () => {
    const user = userEvent.setup();
    render(
      <AdminUsersPanel profile={{ id: "admin-1", role: "super_admin" }} />,
    );

    await screen.findByText("Ada Demo");
    await user.click(screen.getByRole("button", { name: /ada demo/i }));
    await screen.findByRole("heading", { name: "Ada Demo" });
    await user.selectOptions(
      screen.getByLabelText("Community"),
      "c1",
    );
    await user.click(screen.getByRole("button", { name: "Make responder" }));

    await waitFor(() =>
      expect(api).toHaveBeenCalledWith("/auth/assign-responder", {
        method: "POST",
        body: { userId: "u1", communityId: "c1" },
      }),
    );

    await user.selectOptions(
      await screen.findByLabelText("Community"),
      "c1",
    );
    await user.click(
      screen.getByRole("button", { name: "Make community admin" }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith("/auth/assign-community-admin", {
        method: "POST",
        body: { userId: "u1", communityId: "c1" },
      }),
    );
  });
});
