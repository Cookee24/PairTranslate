import "~/utils/rpc/wxt-def";
import { untilAlive } from "~/utils/alive";
import { waitRpc } from "~/utils/rpc/wxt-def";
import { createChapterFrame } from "./chapter";

untilAlive()
	.then(() => waitRpc())
	.then(() => {
		window.ptEpubChapter = createChapterFrame();
	});
