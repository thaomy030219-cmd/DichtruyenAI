import { it, expect } from 'vitest';
import { GoogleGenAI } from '@google/genai';
import { SAFETY_SETTINGS } from '../src/services/api/gemini';
import { listCompatibleGeminiModels } from '../src/services/api/geminiProjects';
import { TRANSLATION_MODEL_IDS } from '../src/constants';

// Opt in explicitly. This test sends only synthetic text and consumes Gemini quota.
it.skipIf(process.env.RUN_HELIUM_LIVE !== '1')('discovers Helium and generates with it without fallback', async () => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error('Missing GEMINI_API_KEY');
    const model = 'gemini-helium';
    expect(TRANSLATION_MODEL_IDS).toContain(model);
    const client = new GoogleGenAI({ apiKey });
    const config = { safetySettings: SAFETY_SETTINGS, maxOutputTokens: 65536 };
    const passage = '林墨推开窗户。外面下着雨。';
    let step = 'catalog';
    try {
        expect(await listCompatibleGeminiModels(apiKey)).toContain(model);
        step = 'stream';
        const stream = await client.models.generateContentStream({
            model, contents: '[[[part_1]]]\n' + passage + '\n[[[/part_1]]]',
            config: { ...config, systemInstruction: 'Dịch sang tiếng Việt. Giữ nguyên hai thẻ, dịch 林墨 thành Lâm Mặc.' }
        });
        let translation = '';
        let version = '';
        let finish;
        for await (const chunk of stream) {
            translation += chunk.text ?? '';
            version = chunk.modelVersion || version;
            finish = chunk.candidates?.[0]?.finishReason || finish;
        }
        console.log('stream', version, finish, translation.slice(0, 200));
        expect(version).toContain('helium');
        expect(finish).toBe('STOP');
        expect(translation).toMatch(/\[\[\[part_1\]\]\][\s\S]*Lâm Mặc[\s\S]*mưa[\s\S]*\[\[\[\/part_1\]\]\]/i);
        step = 'analysis';
        const response = await client.models.generateContent({
            model, contents: passage,
            config: { ...config, systemInstruction: 'Trích xuất tên nhân vật trong đoạn truyện, chỉ trả về tên nguyên văn tiếng Trung.' }
        });
        console.log('analysis', response.modelVersion, response.text?.slice(0, 100));
        expect(response.modelVersion).toContain('helium');
        expect(response.text).toContain('林墨');
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Request failed';
        throw new Error(step + ' ' + message.replaceAll(apiKey, '[redacted]').slice(0, 360));
    }
}, 120_000);
