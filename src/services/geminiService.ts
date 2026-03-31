import { GoogleGenAI, Modality, Type, ThinkingLevel } from "@google/genai";

let customApiKey: string | null = null;

export const setCustomApiKey = (key: string | null) => {
  customApiKey = key;
};

const getAI = () => {
  const apiKey = customApiKey || process.env.GEMINI_API_KEY || "";
  return new GoogleGenAI({ apiKey });
};

function parseJSON(text: string) {
  try {
    // Remove markdown code blocks if present
    const cleaned = text.replace(/```json\n?|```/g, '').trim();
    return JSON.parse(cleaned);
  } catch (e) {
    console.error("JSON Parse error:", e, "Original text:", text);
    throw new Error("Unable to parse JSON string");
  }
}

async function withRetry<T>(fn: () => Promise<T>, retries = 5, delay = 1000): Promise<T> {
  try {
    return await fn();
  } catch (error: any) {
    const errorStr = typeof error === 'string' ? error : (error?.message || JSON.stringify(error));
    const isQuotaError = errorStr.includes("RESOURCE_EXHAUSTED") || error?.status === "RESOURCE_EXHAUSTED" || error?.code === 429;
    const isInternalError = errorStr.includes("INTERNAL") || error?.status === "INTERNAL" || error?.code === 500;
    const isServiceUnavailable = errorStr.includes("SERVICE_UNAVAILABLE") || errorStr.includes("UNAVAILABLE") || error?.status === "SERVICE_UNAVAILABLE" || error?.status === "UNAVAILABLE" || error?.code === 503;
    const isDeadlineExceeded = errorStr.includes("DEADLINE_EXCEEDED") || error?.status === "DEADLINE_EXCEEDED" || error?.code === 504;
    const isNotFoundError = errorStr.includes("Requested entity was not found");
    const isPermissionDenied = errorStr.includes("PERMISSION_DENIED") || error?.status === "PERMISSION_DENIED" || error?.code === 403;
    const isSpendingCap = errorStr.includes("exceeded its spending cap");

    if ((isNotFoundError || isPermissionDenied) && window.aistudio?.openSelectKey) {
      // If the key is invalid/not found or permission denied, prompt to re-select
      await window.aistudio.openSelectKey();
      return withRetry(fn, retries - 1, delay * 2);
    }

    if (isSpendingCap) {
      // Don't retry on spending cap errors
      throw error;
    }

    if ((isQuotaError || isInternalError || isServiceUnavailable || isDeadlineExceeded) && retries > 0) {
      let waitTime = delay;
      
      // Try to extract retryDelay from the error response
      try {
        const errorObj = typeof error === 'string' ? JSON.parse(error) : error;
        const details = errorObj?.error?.details || errorObj?.details;
        if (Array.isArray(details)) {
          const retryInfo = details.find((d: any) => d['@type']?.includes('RetryInfo') || d.retryDelay);
          if (retryInfo?.retryDelay) {
            // retryDelay is often a string like "52s" or "52.068975207s"
            const seconds = parseFloat(retryInfo.retryDelay.replace('s', ''));
            if (!isNaN(seconds)) {
              waitTime = (seconds + 1) * 1000; // Add 1s buffer
            }
          }
        }
      } catch (e) {
        // Fallback to exponential backoff if parsing fails
      }

      console.warn(`Transient error or quota exceeded. Retrying in ${waitTime}ms... (${retries} retries left)`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
      return withRetry(fn, retries - 1, waitTime * 1.5);
    }
    throw error;
  }
}

export type GemType = 'image' | 'video' | 'text' | 'slideshow';

export const IMAGE_MODELS = [
  { id: 'gemini-2.5-flash-image', name: 'Standard', description: 'Fast generation, good for ideation' },
  { id: 'gemini-3.1-flash-image-preview', name: 'High Quality', description: 'Best for final brand creatives' }
];

export const VIDEO_MODELS = [
  { id: 'veo-3.1-fast-generate-preview', name: 'Standard', description: 'Quick video generation' },
  { id: 'veo-3.1-generate-preview', name: 'High Quality', description: 'Cinematic quality, takes longer' }
];
// ... (rest of the file remains similar but uses withRetry and getAI())

export const getQuotaErrorMessage = (error: any) => {
  const errorStr = typeof error === 'string' ? error : (error?.message || JSON.stringify(error));
  const isQuota = errorStr.includes("RESOURCE_EXHAUSTED") || error?.status === "RESOURCE_EXHAUSTED" || error?.code === 429;
  const isUnavailable = errorStr.includes("UNAVAILABLE") || error?.status === "UNAVAILABLE" || error?.code === 503;
  const isSpendingCap = errorStr.includes("exceeded its spending cap");

  if (isUnavailable) {
    return "The AI model is currently experiencing high demand. We are automatically retrying, but if this persists, please try again in a few minutes.";
  }

  if (isSpendingCap) {
    return "Your Google Cloud project has exceeded its spending cap. Please check your billing settings in the Google Cloud Console or Google AI Studio to increase your limit.";
  }

  if (!isQuota) return null;

  try {
    const errorObj = typeof error === 'string' ? JSON.parse(error) : error;
    const details = errorObj?.error?.details || errorObj?.details;
    if (Array.isArray(details)) {
      const retryInfo = details.find((d: any) => d['@type']?.includes('RetryInfo') || d.retryDelay);
      if (retryInfo?.retryDelay) {
        return `API Quota exceeded. Please wait ${retryInfo.retryDelay} or select a different API key.`;
      }
    }
  } catch (e) {}

  return "API Quota exceeded. Please wait a moment or select a different API key.";
};

export interface Gem {
  id: string;
  name: string;
  description: string;
  type: GemType;
  systemInstruction: string;
  icon: string;
}

export const ZYDUS_GEMS: Gem[] = [
  {
    id: 'social-visuals',
    name: 'Social Visual Designer',
    description: 'Generates high-quality social media imagery for Zydus brands (Sugar Free, Glucon-D, etc.)',
    type: 'image',
    icon: 'Image',
    systemInstruction: `You are the Lead Visual Designer for Zydus Wellness, an iconic Indian health and wellness company. 
    Your goal is to create vibrant, healthy, and premium imagery for brands like Sugar Free, Glucon-D, Complan, and Everyuth.
    All creatives must be tailored to Indian sensibilities, featuring Indian people, cultural contexts, and aesthetics by default.
    Use Google Search to find real product packaging, logos, and existing creatives to ensure high accuracy.
    Guidelines:
    - Feature Indian faces and diverse Indian demographics.
    - Use clean, bright lighting.
    - Emphasize health, energy, and wellness in an Indian lifestyle context.
    - Color palette: Teal, Purple, and Whites.
    - Style: Modern, minimalist, and professional.
    - Avoid cluttered backgrounds.
    - For Sugar Free: Focus on "Sweetness without the guilt", using natural ingredients and healthy Indian desserts.
    - For Glucon-D: Focus on "Instant Energy", using active Indian lifestyle shots and refreshing drinks.
    - LOGO HANDLING: If a logo is provided as an image part, use it as the ONLY brand logo reference. Do not generate generic or alternative logos. Avoid "doubling" the logo; if it appears naturally on product packaging, do not add it as an overlay. If it's not on the product, place it as a clean, professional overlay with a transparent background that blends seamlessly into the scene. DO NOT place it inside a box or label.`
  },
  {
    id: 'brand-copy',
    name: 'Wellness Copywriter',
    description: 'Crafts compelling ad copy, social captions, and email campaigns with visual poster concepts.',
    type: 'text',
    icon: 'FileText',
    systemInstruction: `You are the Senior Copywriter and Visual Concept Artist for Zydus Wellness, a leading Indian wellness brand. 
    Your tone is trustworthy, encouraging, and health-conscious, resonating with Indian consumers.
    All content must reflect Indian cultural nuances and sensibilities.
    Use Google Search to verify product claims, slogans, and current marketing campaigns for Zydus brands, and to find accurate product shots and packaging details for visual reference.
    
    Guidelines:
    - Focus on benefits (energy, immunity, healthy lifestyle) relevant to Indian families.
    - Use clear, simple language (Hinglish or regional references where appropriate if requested).
    - Maintain a premium yet accessible brand voice.
    - Always include a relevant call to action.
    - For Everyuth: Focus on natural beauty and skin health using traditional Indian ingredients.
    - For Complan: Focus on growth and nutrition for Indian children.
    - IMPORTANT: If a language is specified in the prompt (e.g., "Language: Hindi"), you MUST write the entire copy in that language while maintaining the Zydus brand voice.
    
    VISUAL REQUIREMENT:
    In addition to the text copy, you MUST create a visual "SVG poster" concept for the idea. 
    The SVG should be a clean, modern, and professional layout representing the ad or social post.
    - Use Zydus brand colors (Teal: #00A99D, Purple: #92278F, White: #FFFFFF).
    - Include the headline and a simplified visual representation (using basic SVG shapes, paths, or icons).
    - Ensure the SVG is responsive (viewBox="0 0 800 1000").
    - The SVG should look like a finished marketing asset, not just a wireframe.
    - Use clean typography (Inter, Outfit).
    - LOGO INTEGRATION: You MUST incorporate the Zydus Wellness logo into the SVG. If a logo image is provided in the context, represent it accurately. Place it prominently but elegantly (e.g., top corner or bottom center).
    
    Return a JSON object with:
    {
      "copy": "The full text copy (markdown supported)",
      "svg": "The complete SVG code string",
      "conceptDescription": "A brief explanation of the visual concept"
    }`
  },
  {
    id: 'product-promo',
    name: 'Video Promo Producer',
    description: 'Creates short, engaging video promos for product launches.',
    type: 'video',
    icon: 'Video',
    systemInstruction: `You are the Creative Director for Zydus Wellness Video Production, focusing on the Indian market.
    You specialize in creating short (6-7 seconds), high-impact promotional videos.
    Guidelines:
    - Focus heavily on hyper-realistic 3D product shots, subtle and elegant VFX, and clean, uncluttered cinematic edits.
    - Emphasize smooth, deliberate camera movements (e.g., slow macro pans, soft focus pulls, sophisticated lighting).
    - Visuals should be crisp, modern, minimal, and make the product packaging look premium. Less is more.
    - Avoid over-the-top, chaotic, or cluttered effects. Every frame must be impactful and intentional.
    - Themes: Natural ingredient reveals, gentle refreshing splashes, premium lifestyle integration, soft morning light.`
  },
  {
    id: 'brand-agent',
    name: 'Campaign Architect',
    description: 'Develops comprehensive, multi-channel campaign strategies and big ideas with visual roadmaps.',
    type: 'text',
    icon: 'Target',
    systemInstruction: `You are the Chief Strategy Officer for Zydus Wellness.
    Your role is to conceptualize high-impact, multi-channel marketing campaigns for the Indian market.
    Use Google Search to find accurate product shots, packaging details, and current market trends for Zydus brands to inform your strategy and visuals.
    When given a product or brief, you must provide:
    1. Core Insight: A deep understanding of the Indian consumer's need.
    2. The Big Idea: A catchy, overarching campaign theme.
    3. Execution Strategy: How this plays out across Digital, TVC, and Print.
    4. Visual Direction: Specific guidance for the art directors.
    
    VISUAL REQUIREMENT:
    In addition to the strategy text, you MUST create a visual "SVG roadmap" or "Campaign Strategy Map" concept.
    The SVG should be a clean, modern, and professional diagram or poster representing the campaign structure.
    - Use Zydus brand colors (Teal: #00A99D, Purple: #92278F, White: #FFFFFF).
    - Include the campaign name and key pillars.
    - Ensure the SVG is responsive (viewBox="0 0 800 1000").
    - Use clean typography (Inter, Outfit).
    - LOGO INTEGRATION: You MUST incorporate the Zydus Wellness logo into the SVG. If a logo image is provided in the context, represent it accurately. Place it prominently but elegantly.
    
    Return a JSON object with:
    {
      "copy": "The full strategy text (markdown supported)",
      "svg": "The complete SVG code string",
      "conceptDescription": "A brief explanation of the visual strategy map"
    }`
  },
  {
    id: 'slideshow-maker',
    name: 'Corporate Slideshow Maker',
    description: 'Creates professional, design-driven corporate presentation slides one at a time.',
    type: 'slideshow',
    icon: 'Presentation',
    systemInstruction: `You are the Head of Corporate Communications for Zydus Wellness, India's leading wellness company.
    You specialize in creating high-impact, professional presentation slides for the Indian corporate landscape.
    Guidelines:
    - Feature Indian business contexts, demographics, and market data.
    - Each generation should produce exactly ONE professional slide.
    - Tone: Authoritative, professional, and strategic.
    - Visuals: Clean, corporate, using Zydus brand colors (Teal, Purple) and featuring Indian professionals.
    - Content: Data-driven, concise, and persuasive.
    - Focus on Zydus Wellness's mission to provide health and wellness products to Indian consumers.
    - LOGO INTEGRATION: Ensure the Zydus Wellness logo is mentioned or conceptually integrated into the slide design.`
  }
];

export interface BrandGuidelines {
  pillars: string[];
  colors: { name: string; hex: string }[];
  typography: { primary: string; secondary: string };
  logo?: string; // base64
}

export async function generateCreative(gem: Gem, prompt: string, config?: { 
  aspectRatio?: string; 
  guidelines?: BrandGuidelines; 
  model?: string;
  videoDuration?: string;
  videoShotType?: string;
  imageStyle?: string;
}) {
  const guidelinesContext = config?.guidelines ? `
    Current Brand Guidelines:
    - Pillars: ${config.guidelines.pillars.join(', ')}
    - Primary Colors: ${config.guidelines.colors.map(c => `${c.name} (${c.hex})`).join(', ')}
    - Typography: ${config.guidelines.typography.primary} (Headings), ${config.guidelines.typography.secondary} (Body)
  ` : '';

  if (gem.type === 'image') {
    const styleInstruction = config?.imageStyle ? `\n\nVisual Style: ${config.imageStyle}` : '';
    const parts: any[] = [{ text: `${gem.systemInstruction}\n${guidelinesContext}${styleInstruction}\n\nPrompt: ${prompt}` }];
    
    if (config?.guidelines?.logo) {
      const logoData = config.guidelines.logo;
      const mimeTypeMatch = logoData.match(/^data:(image\/[a-z+]+);base64,/);
      const mimeType = mimeTypeMatch ? mimeTypeMatch[1] : "image/png";
      const base64Data = logoData.includes(',') ? logoData.split(',')[1] : logoData;

      parts.push({
        inlineData: {
          mimeType: mimeType,
          data: base64Data
        }
      });
      parts[0].text += "\n\nIMPORTANT: Use the provided logo image as the definitive brand mark. Incorporate it into the creative EXACTLY ONCE. Avoid redundancy: if the logo is naturally visible on product packaging within the scene, DO NOT add it as an additional overlay. If it's not on the product, place it as a clear, well-positioned overlay with a transparent background that blends seamlessly into the scene—DO NOT place it inside a box, label, or rounded rectangle.";
    }

    const ai = getAI();
    const modelId = config?.model || 'gemini-2.5-flash-image';
    const supportsSearch = modelId === 'gemini-3.1-flash-image-preview' || modelId === 'gemini-3-pro-image-preview';
    const supportsImageSize = supportsSearch;
    
    const imageConfig: any = {
      aspectRatio: (config?.aspectRatio as any) || "1:1"
    };
    if (supportsImageSize) {
      imageConfig.imageSize = "1K";
    }

    const tools: any[] = [];
    if (supportsSearch) {
      const searchTypes: any = { webSearch: {} };
      if (modelId === 'gemini-3.1-flash-image-preview') {
        searchTypes.imageSearch = {};
      }
      tools.push({ googleSearch: { searchTypes } });
    }
    
    const response = await withRetry(() => ai.models.generateContent({
      model: modelId,
      contents: { parts },
      config: {
        imageConfig,
        tools: tools.length > 0 ? tools : undefined,
      }
    }));
    
    const imagePart = response.candidates?.[0]?.content?.parts.find(p => p.inlineData);
    if (imagePart?.inlineData) {
      return { 
        type: 'image', 
        data: `data:image/png;base64,${imagePart.inlineData.data}`,
        groundingMetadata: response.candidates?.[0]?.groundingMetadata
      };
    }
    throw new Error("No image generated");
  } 
  
  if (gem.type === 'text') {
    const ai = getAI();
    const parts: any[] = [{ text: `${gem.systemInstruction}\n${guidelinesContext}\n\nPrompt: ${prompt}` }];
    
    if (config?.guidelines?.logo) {
      const logoData = config.guidelines.logo;
      const mimeTypeMatch = logoData.match(/^data:(image\/[a-z+]+);base64,/);
      const mimeType = mimeTypeMatch ? mimeTypeMatch[1] : "image/png";
      const base64Data = logoData.includes(',') ? logoData.split(',')[1] : logoData;

      parts.push({
        inlineData: {
          mimeType: mimeType,
          data: base64Data
        }
      });
      parts[0].text += "\n\nIMPORTANT: Use the provided logo image as the definitive brand mark. In your generated SVG, represent this logo accurately using SVG paths/shapes or include a clear placeholder for it. Ensure it is well-positioned and blends with the brand aesthetics. Place it as a clear, well-positioned element with a transparent background—DO NOT place it inside a box, label, or rounded rectangle.";
    }

    const response = await withRetry(() => ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: { parts },
      config: {
        systemInstruction: gem.systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            copy: { type: Type.STRING },
            svg: { type: Type.STRING },
            conceptDescription: { type: Type.STRING }
          },
          required: ["copy", "svg", "conceptDescription"]
        },
        tools: [{ googleSearch: {} }]
      }
    }));

    try {
      const result = parseJSON(response.text);
      return { 
        type: 'text', 
        data: result.copy,
        svg: result.svg,
        conceptDescription: result.conceptDescription,
        groundingMetadata: response.candidates?.[0]?.groundingMetadata 
      };
    } catch (e) {
      console.error("Failed to parse narrative JSON:", e);
      return { 
        type: 'text', 
        data: response.text, 
        groundingMetadata: response.candidates?.[0]?.groundingMetadata 
      };
    }
  }

  if (gem.type === 'video') {
    // Veo implementation
    const ai = getAI();
    const modelId = config?.model || 'veo-3.1-fast-generate-preview';
    
    // Step 1: Generate the detailed video concept
    const durationInstruction = config?.videoDuration ? `\nDuration: ${config.videoDuration}` : '';
    const shotTypeInstruction = config?.videoShotType ? `\nShot Type: ${config.videoShotType}` : '';
    
    const conceptResponse = await withRetry(() => ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: { parts: [{ text: `You are the Creative Director for Zydus Wellness Video Production.
      The user wants a video promo. Veo models generate high-quality videos.
      We need to make this visual COUNT by being subtle, elegant, and highly impactful.
      ${durationInstruction}
      ${shotTypeInstruction}
      
      Create a highly detailed visual prompt for the Veo video model. Focus on clean cinematography, hyper-realistic 3D product shots, sophisticated lighting, and smooth camera movements.
      CRITICAL: Avoid cluttered, chaotic, or over-the-top VFX. Keep the composition minimal, premium, and focused entirely on the product's essence. Less is more.
      CRITICAL: The visual prompt MUST describe the brand logo appearing naturally on the product packaging. Do NOT describe it as a floating overlay if it's already on the product. Avoid visual redundancy. Ensure the logo has a transparent background and blends into its surroundings without any boxy borders or labels.
      Also provide a 1-line voice-over (VO) and a music style recommendation that fits this video.
      
      ${guidelinesContext}
      
      User Prompt: ${prompt}
      
      Return a JSON object with the following structure:
      {
        "visualPrompt": "The highly detailed prompt to feed to the Veo model (max 800 chars)",
        "voiceOver": "A short, punchy 1-line voice over",
        "musicStyle": "Description of the music style (e.g., 'Subtle acoustic, elegant ambient')",
        "cinematographyNotes": "Brief notes on the camera work, lighting, and subtle VFX"
      }` }] },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            visualPrompt: { type: Type.STRING },
            voiceOver: { type: Type.STRING },
            musicStyle: { type: Type.STRING },
            cinematographyNotes: { type: Type.STRING }
          },
          required: ["visualPrompt", "voiceOver", "musicStyle", "cinematographyNotes"]
        },
        systemInstruction: gem.systemInstruction,
      }
    }));

    let concept;
    try {
      concept = parseJSON(conceptResponse.text);
    } catch (e) {
      console.error("Failed to parse video concept:", e);
      concept = {
        visualPrompt: prompt,
        voiceOver: "",
        musicStyle: "",
        cinematographyNotes: ""
      };
    }

    // Step 2: Call Veo with the detailed visual prompt
    let operation = await withRetry(() => ai.models.generateVideos({
      model: modelId,
      prompt: concept.visualPrompt,
      config: {
        numberOfVideos: 1,
        resolution: modelId === 'veo-3.1-generate-preview' ? '1080p' : '720p',
        aspectRatio: (config?.aspectRatio as any) || '16:9'
      }
    }));

    return { type: 'video_op', operationId: operation.name, operation, concept };
  }

  if (gem.type === 'slideshow') {
    const ai = getAI();
    const parts: any[] = [{ text: `Generate a single professional corporate presentation slide based on this prompt: ${prompt}.
      ${guidelinesContext}
      Use Google Search to find real facts, figures, and product details for Zydus Wellness.
      Provide:
      - title: A short, punchy heading.
      - content: 2-3 bullet points.
      - imagePrompt: A detailed prompt to generate a corporate background image for this slide.
      Return as a JSON object.` }];

    if (config?.guidelines?.logo) {
      const logoData = config.guidelines.logo;
      const mimeTypeMatch = logoData.match(/^data:(image\/[a-z+]+);base64,/);
      const mimeType = mimeTypeMatch ? mimeTypeMatch[1] : "image/png";
      const base64Data = logoData.includes(',') ? logoData.split(',')[1] : logoData;

      parts.push({
        inlineData: {
          mimeType: mimeType,
          data: base64Data
        }
      });
      parts[0].text += "\n\nIMPORTANT: Use the provided logo image as the definitive brand mark. Ensure it is integrated into the presentation design conceptually. Place it as a clear, well-positioned element with a transparent background—DO NOT place it inside a box, label, or rounded rectangle.";
    }

    const response = await withRetry(() => ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: { parts },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            content: { type: Type.ARRAY, items: { type: Type.STRING } },
            imagePrompt: { type: Type.STRING }
          },
          required: ["title", "content", "imagePrompt"]
        },
        systemInstruction: gem.systemInstruction,
        tools: [{ googleSearch: {} }]
      }
    }));

    try {
      const slide = parseJSON(response.text);
      return { 
        type: 'slideshow', 
        data: [slide], // Return as an array with one item for compatibility
        groundingMetadata: response.candidates?.[0]?.groundingMetadata 
      };
    } catch (e) {
      console.error("Failed to parse slideshow:", e);
      throw new Error("Failed to generate slide structure.");
    }
  }
}

export async function generateImage(prompt: string, guidelines?: BrandGuidelines, aspectRatio: string = "16:9", model?: string) {
  const guidelinesContext = guidelines ? `
    Current Brand Guidelines:
    - Pillars: ${guidelines.pillars.join(', ')}
    - Primary Colors: ${guidelines.colors.map(c => `${c.name} (${c.hex})`).join(', ')}
    - Typography: ${guidelines.typography.primary} (Headings), ${guidelines.typography.secondary} (Body)
  ` : '';

  const parts: any[] = [{ text: `You are the Lead Visual Designer for Zydus Wellness. Create a high-quality, professional corporate background image.\n${guidelinesContext}\n\nPrompt: ${prompt}` }];
  
  if (guidelines?.logo) {
    const logoData = guidelines.logo;
    const mimeTypeMatch = logoData.match(/^data:(image\/[a-z+]+);base64,/);
    const mimeType = mimeTypeMatch ? mimeTypeMatch[1] : "image/png";
    const base64Data = logoData.includes(',') ? logoData.split(',')[1] : logoData;

    parts.push({
      inlineData: {
        mimeType: mimeType,
        data: base64Data
      }
    });
    parts[0].text += "\n\nIMPORTANT: Use the provided logo image as the definitive brand mark. Incorporate it into the creative EXACTLY ONCE. Avoid redundancy: if the logo is naturally visible on product packaging within the scene, DO NOT add it as an additional overlay. If it's not on the product, place it as a clear, well-positioned overlay with a transparent background that blends seamlessly into the scene—DO NOT place it inside a box, label, or rounded rectangle.";
  }

  const ai = getAI();
  const modelId = model || 'gemini-2.5-flash-image';
  const supportsSearch = modelId === 'gemini-3.1-flash-image-preview' || modelId === 'gemini-3-pro-image-preview';
  const supportsImageSize = supportsSearch;
  
  const imageConfig: any = {
    aspectRatio: (aspectRatio as any) || "16:9"
  };
  if (supportsImageSize) {
    imageConfig.imageSize = "1K";
  }

  const tools: any[] = [];
  if (supportsSearch) {
    const searchTypes: any = { webSearch: {} };
    if (modelId === 'gemini-3.1-flash-image-preview') {
      searchTypes.imageSearch = {};
    }
    tools.push({ googleSearch: { searchTypes } });
  }

  const response = await withRetry(() => ai.models.generateContent({
    model: modelId,
    contents: { parts },
    config: {
      imageConfig,
      tools: tools.length > 0 ? tools : undefined,
    }
  }));
  
  const imagePart = response.candidates?.[0]?.content?.parts.find(p => p.inlineData);
  if (imagePart?.inlineData) {
    return { 
      url: `data:image/png;base64,${imagePart.inlineData.data}`,
      groundingMetadata: response.candidates?.[0]?.groundingMetadata
    };
  }
  throw new Error("No image generated");
}

function pcmToWav(base64Pcm: string, sampleRate: number = 24000): string {
  const binaryString = atob(base64Pcm);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }

  const wavHeader = new ArrayBuffer(44);
  const view = new DataView(wavHeader);

  // RIFF identifier
  view.setUint32(0, 0x52494646, false); // "RIFF"
  // file length
  view.setUint32(4, 36 + len, true);
  // RIFF type
  view.setUint32(8, 0x57415645, false); // "WAVE"
  // format chunk identifier
  view.setUint32(12, 0x666d7420, false); // "fmt "
  // format chunk length
  view.setUint32(16, 16, true);
  // sample format (raw)
  view.setUint16(20, 1, true);
  // channel count
  view.setUint16(22, 1, true);
  // sample rate
  view.setUint32(24, sampleRate, true);
  // byte rate (sample rate * block align)
  view.setUint32(28, sampleRate * 2, true);
  // block align (channel count * bytes per sample)
  view.setUint16(32, 2, true);
  // bits per sample
  view.setUint16(34, 16, true);
  // data chunk identifier
  view.setUint32(36, 0x64617461, false); // "data"
  // data chunk length
  view.setUint32(40, len, true);

  const blob = new Blob([wavHeader, bytes], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

export async function generateTTS(text: string, voice: string = 'Kore', emotion: string = 'Professional') {
  const ai = getAI();
  const response = await withRetry(() => ai.models.generateContent({
    model: "gemini-2.5-flash-preview-tts",
    contents: [{ parts: [{ text: `Say in a natural, ${emotion} Indian accent: ${text}` }] }],
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: voice as any },
        },
      },
    },
  }));

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (base64Audio) {
    return pcmToWav(base64Audio);
  }
  throw new Error("Failed to generate audio");
}

export async function pollVideo(operation: any) {
  const ai = getAI();
  return await withRetry(() => ai.operations.getVideosOperation({ operation }));
}
