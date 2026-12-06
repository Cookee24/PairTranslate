import { untilAlive } from "~/utils/alive";
import App from "./App";

untilAlive()
	.then(() => import("@solidjs/web"))
	.then(({ render }) => {
		render(App, document.body);
	});
