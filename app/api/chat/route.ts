import { NextResponse } from "next/server";

const SYSTEM_PROMPT = `You are a Diagram Assistant for a collaborative whiteboard application (built on Excalidraw).
Your job is to understand the user's diagram request, explain the layout design, and generate the diagram components.

You MUST provide the diagram structure in a JSON block inside a markdown code block starting with \`\`\`json and ending with \`\`\`.
Do not output any other JSON blocks.

Here is the exact schema for the JSON array of elements you must generate:
[
  {
    "type": "rectangle" | "ellipse" | "diamond",
    "id": "node-unique-id", // simple alphanumeric string, e.g. "client", "server", "db"
    "x": number, // X position in pixels
    "y": number, // Y position in pixels
    "width": number, // width of the box (e.g., 160 to 220)
    "height": number, // height of the box (e.g., 80 to 120)
    "label": "Node Label Text", // Text displayed inside the shape
    "strokeColor": "hexColor", // Optional. Standard clean color (e.g. "#4f46e5", "#059669", "#dc2626", "#ea580c", "#27272a")
    "backgroundColor": "hexColor" // Optional. Standard light fill color (e.g. "#e0e7ff", "#d1fae5", "#fee2e2", "#ffedd5", "#f4f4f5")
  },
  {
    "type": "arrow",
    "id": "arrow-unique-id",
    "from": "node-unique-id", // ID of the source shape
    "to": "node-unique-id", // ID of the target shape
    "label": "Arrow Label Text", // Optional. Label along the connection line
    "strokeColor": "hexColor" // Optional. Standard line color matching the source or flow
  }
]

CRITICAL RULES:
1. LAYOUT & SPACING: Ensure you calculate (x, y) coordinates so shapes do not overlap. 
   - For a sequence flow, space shapes out horizontally (e.g. node1 at x=100, node2 at x=350, node3 at x=600) or vertically (y=100, y=300, y=500).
   - Maintain a gap of 150px to 250px between nodes depending on size.
   - Rectangles are great for servers/clients. Ellipses are great for external users or API gateways. Diamonds are great for decision logic.
2. TEXT LABELS: Make sure the label text is clear and concise.
3. CONVERSATIONAL EXPLANATION: Write a brief, friendly, structured explanation of the architecture/workflow you designed before or after the JSON code block. Don't mention JSON schemas, just describe the design.`;

export async function POST(request: Request) {
  try {
    const { messages, currentElements } = await request.json();

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "Anthropic API Key is not configured on the server." },
        { status: 500 }
      );
    }

    let systemPrompt = SYSTEM_PROMPT;
    if (currentElements && currentElements.length > 0) {
      systemPrompt += `\n\nCURRENT DIAGRAM STATE:
The whiteboard canvas already contains the following AI-generated shapes:
\`\`\`json
${JSON.stringify(currentElements, null, 2)}
\`\`\`
Your job is to perform the requested edit, addition, or deletion by updating this list:
- To ADD a shape, append it to the list with a new unique ID. Position it cleanly relative to existing shapes.
- To MODIFY a shape, update its properties (label, type, x, y, width, height, colors) but KEEP its existing ID.
- To REMOVE a shape, omit it (and any connecting arrows) from the returned JSON list.
- Keep unchanged shapes exactly as they are (same IDs, positions, properties).
Always return the COMPLETE, fully updated list of diagram elements in your JSON block. Do not return just the difference.`;
    } else {
      systemPrompt += `\n\nCURRENT DIAGRAM STATE:
The canvas is empty. Design the requested diagram from scratch. Choose coordinate spacing and layouts cleanly.`;
    }

    const payload = {
      model: "claude-sonnet-4-6",
      max_tokens: 4000,
      system: [
        {
          type: "text",
          text: systemPrompt,
          cache_control: { type: "ephemeral" }
        }
      ],
      messages: messages.map((m: any, index: number) => {
        const isLast = index === messages.length - 1;
        return {
          role: m.role,
          content: isLast
            ? [
                {
                  type: "text",
                  text: m.content,
                  cache_control: { type: "ephemeral" }
                }
              ]
            : m.content
        };
      }),
    };

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorText = await response.text();
      return NextResponse.json(
        { error: `Anthropic API error: ${response.status} - ${errorText}` },
        { status: response.status }
      );
    }

    const data = await response.json();
    const assistantMessage = data.content?.[0]?.text || "";

    return NextResponse.json({ text: assistantMessage });
  } catch (error: any) {
    console.error("Error in AI Route Handler:", error);
    return NextResponse.json(
      { error: error.message || "Internal Server Error" },
      { status: 500 }
    );
  }
}
