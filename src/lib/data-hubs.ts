import { accessibleHubs, canAccessPath, visibleItems, type UserAccess } from "@/components/nav";

export function dataHubs(user: UserAccess | null) {
  return accessibleHubs(user)
    .filter(h => h.href !== "/data")
    .map(h => ({ ...h, items: visibleItems(h, user).filter(i => !i.hidden && canAccessPath(i.href, user)) }))
    .filter(h => h.items.length);
}

export function dataMappen(user: UserAccess | null) {
  return [
    { name: "Werknemers", path: "/werknemers" },
    { name: "Klanten", path: "/klanten" },
    { name: "Plaatsingen", path: "/plaatsingen" },
    { name: "Plaatsingsconcepten", path: "/plaatsingen/nieuw" },
    { name: "Documenten", path: "/documenten" },
    { name: "Analyses", path: "/analyses" },
    { name: "Marktkansen", path: "/marktkansen" },
    { name: "Archief", path: "/archief" },
  ].filter(m => canAccessPath(m.path, user));
}
