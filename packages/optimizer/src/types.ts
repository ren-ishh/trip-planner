import type { OptimizeInput } from "@trip/shared";

export type OpeningPeriod = NonNullable<OptimizeInput["places"][number]["openingHours"]>[number];
