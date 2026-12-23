import { appClient } from "@ballast-js/app/client";
import transforms from "virtual:ballast/client";

appClient({ transforms }).hydrate();
