import { AssistantChat } from "@/components/assistant-chat";
export const metadata={title:"AI Financial Assistant"};
export default function AssistantPage(){return<div className="page"><div className="page-heading"><h1>AI financial assistant</h1><p>Ask practical questions grounded in your real financial records.</p></div><AssistantChat/></div>}
