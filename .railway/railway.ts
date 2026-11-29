import { defineRailway, github, project, service } from "railway/iac";
// This repository manages only its own resources in the environment. Other
// repositories export their own partial name.
// See https://docs.railway.com/infrastructure-as-code#multi-repo-projects
export const partial = "monopoly-table";
export default defineRailway(() => {
  const monopolyTable = service("monopoly-table", {
    source: github("NullOcean/monopoly-table"),
    build: { buildCommand: "npm run build", buildEnvironment: "V3", builder: "RAILPACK" },
    start: "npm start",
    healthcheck: "/api/state",
    healthcheckTimeout: 300,
    replicas: { "sfo": 1 },
  });

  return project("monopoly-table", {
    variables: { managed: false },
    resources: [monopolyTable],
  });
});
