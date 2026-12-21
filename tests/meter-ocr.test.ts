import { afterEach, describe, expect, it, vi } from "vitest";
import { dropSeparatorOnes, parseGeminiReply, parseGroqReply, readMeter } from "@/lib/meter-ocr";

const g = (content: string) => ({ choices: [{ message: { content } }] });

describe("parseGroqReply", () => {
  it("đọc JSON thường và JSON bọc trong khối mã", () => {
    expect(parseGroqReply(g('{"readable":true,"reading":260.8}'))).toEqual({ ok: true, reading: 260.8 });
    expect(parseGroqReply(g('```json\n{"readable": true, "reading": 1342}\n```'))).toEqual({ ok: true, reading: 1342 });
  });
  it("đọc chuỗi chữ số có số 0 đứng đầu", () => {
    expect(parseGroqReply(g('{"readable":true,"digits":"00060.0"}'))).toEqual({ ok: true, reading: 60 });
    expect(parseGroqReply(g('{"readable":true,"digits":"0006 0,0"}'))).toEqual({ ok: true, reading: 60 });
    expect(parseGroqReply(g('{"readable":true,"digits":"00x60.0"}')).ok).toBe(false);
  });
  it("đọc được nhưng chưa chắc thì vẫn trả số kèm cờ unsure", () => {
    expect(parseGroqReply(g('{"readable":true,"digits":"00060.0","unsure":true}'))).toEqual({ ok: true, reading: 60, unsure: true });
    expect(parseGroqReply(g('{"readable":true,"digits":"00060.0","unsure":false}'))).toEqual({ ok: true, reading: 60 });
  });
  it("không chắc hoặc sai định dạng thì báo chưa đọc được", () => {
    expect(parseGroqReply(g('{"readable":false,"reading":null}')).ok).toBe(false);
    expect(parseGroqReply(g('{"readable":true,"reading":null}')).ok).toBe(false);
    expect(parseGroqReply(g("xin lỗi"))).toMatchObject({ ok: false, code: "unreadable" });
    expect(parseGroqReply({}).ok).toBe(false);
  });
  it("chặn số âm hoặc quá lớn", () => {
    expect(parseGroqReply(g('{"readable":true,"reading":-5}')).ok).toBe(false);
    expect(parseGroqReply(g('{"readable":true,"reading":99999999}')).ok).toBe(false);
  });
});

describe("dropSeparatorOnes (đồng hồ nước)", () => {
  it("bỏ các số 1 do vách ngăn bị đọc nhầm", () => {
    expect(dropSeparatorOnes("0101917")).toBe("0097");
    expect(dropSeparatorOnes("01019171")).toBe("0097");
  });
  it("giữ nguyên số thật", () => {
    expect(dropSeparatorOnes("0097")).toBe("0097");
    expect(dropSeparatorOnes("0111")).toBe("0111");
    expect(dropSeparatorOnes("00123")).toBe("00123");
    expect(dropSeparatorOnes("1917.5")).toBe("1917.5");
  });
  it("chỉ áp dụng cho nước và đánh dấu chưa chắc", () => {
    const g = (content: string) => ({ choices: [{ message: { content } }] });
    expect(parseGroqReply(g('{"readable":true,"digits":"0101917"}'), "water")).toEqual({ ok: true, reading: 97, unsure: true });
    expect(parseGroqReply(g('{"readable":true,"digits":"0101917"}'), "elec")).toEqual({ ok: true, reading: 101917 });
  });
});

const gem = (text: string, extra: object[] = []) => ({ candidates: [{ content: { parts: [...extra, { text }] } }] });

describe("parseGeminiReply (định dạng generateContent)", () => {
  it("đọc JSON trong candidates, ghép các phần chữ và bỏ phần suy nghĩ", () => {
    expect(parseGeminiReply(gem('{"readable":true,"digits":"00060.0"}'))).toEqual({ ok: true, reading: 60 });
    expect(parseGeminiReply(gem('{"readable":true,"digits":"0097"}', [{ text: "đang nghĩ...", thought: true }]), "water")).toEqual({ ok: true, reading: 97 });
    expect(parseGeminiReply({ candidates: [{ content: { parts: [{ text: '{"readable":true,' }, { text: '"digits":"0042"}' }] } }] })).toEqual({ ok: true, reading: 42 });
  });
  it("bị chặn hoặc rỗng thì báo chưa đọc được", () => {
    expect(parseGeminiReply({ candidates: [{ finishReason: "SAFETY" }] })).toMatchObject({ ok: false, code: "unreadable" });
    expect(parseGeminiReply({ promptFeedback: { blockReason: "OTHER" } })).toMatchObject({ ok: false, code: "unreadable" });
  });
  it("vẫn áp dụng bỏ vách ngăn cho đồng hồ nước", () => {
    expect(parseGeminiReply(gem('{"readable":true,"digits":"0101917"}'), "water")).toEqual({ ok: true, reading: 97, unsure: true });
  });
});

describe("readMeter: chọn Gemini hay Groq theo khóa", () => {
  const OLD = { ...process.env };
  afterEach(() => {
    process.env = { ...OLD };
    vi.unstubAllGlobals();
  });
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

  it("không có khóa nào thì báo no_key", async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GROQ_API_KEY;
    expect(await readMeter("AAAA", "image/jpeg", "elec")).toMatchObject({ ok: false, code: "no_key" });
  });

  it("có GEMINI_API_KEY thì gọi Gemini với mô hình mặc định, gửi ảnh và khóa trong header", async () => {
    process.env.GEMINI_API_KEY = "gk";
    process.env.GROQ_API_KEY = "qk"; // có cả hai thì ưu tiên Gemini
    delete process.env.GEMINI_MODEL;
    const fetchMock = vi.fn(async () => json(gem('{"readable":true,"digits":"00060.0"}')));
    vi.stubGlobal("fetch", fetchMock);
    const r = await readMeter("QUJD", "image/jpeg", "elec");
    expect(r).toEqual({ ok: true, reading: 60, raw: "00060.0", by: "Gemini" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("gk");
    const body = JSON.parse(String(init.body));
    expect(body.contents[0].parts[1]).toEqual({ inline_data: { mime_type: "image/jpeg", data: "QUJD" } });
    expect(body.generationConfig).toMatchObject({ responseMimeType: "application/json", thinkingConfig: { thinkingLevel: "low" } });
  });

  it("GEMINI_MODEL đổi được mô hình", async () => {
    process.env.GEMINI_API_KEY = "gk";
    process.env.GEMINI_MODEL = "gemini-3.5-flash-lite";
    const fetchMock = vi.fn(async () => json(gem('{"readable":true,"digits":"0097"}')));
    vi.stubGlobal("fetch", fetchMock);
    await readMeter("QUJD", "image/jpeg", "water");
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toContain("/models/gemini-3.5-flash-lite:generateContent");
  });

  it("mô hình từ chối thinkingConfig thì thử lại không kèm tham số đó", async () => {
    process.env.GEMINI_API_KEY = "gk";
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ error: { message: "Unknown name thinkingConfig" } }, 400))
      .mockResolvedValueOnce(json(gem('{"readable":true,"digits":"00123.4"}')));
    vi.stubGlobal("fetch", fetchMock);
    const r = await readMeter("QUJD", "image/jpeg", "elec");
    expect(r).toMatchObject({ ok: true, reading: 123.4 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String((fetchMock.mock.calls[1] as unknown as [string, RequestInit])[1].body)).generationConfig.thinkingConfig).toBeUndefined();
  });

  it("báo rõ khi hết hạn mức (429) và khi khóa sai", async () => {
    process.env.GEMINI_API_KEY = "gk";
    vi.stubGlobal("fetch", vi.fn(async () => json({ error: { message: "quota" } }, 429)));
    expect(await readMeter("QUJD", "image/jpeg", "elec")).toMatchObject({ ok: false, code: "quota" });
    vi.stubGlobal("fetch", vi.fn(async () => json({ error: { message: "API key not valid. Please pass a valid API key." } }, 400)));
    const bad = await readMeter("QUJD", "image/jpeg", "elec");
    expect(bad).toMatchObject({ ok: false, code: "error" });
    expect((bad as { message: string }).message).toMatch(/GEMINI_API_KEY/);
  });

  it("chỉ có GROQ_API_KEY thì vẫn dùng Groq như cũ", async () => {
    delete process.env.GEMINI_API_KEY;
    process.env.GROQ_API_KEY = "qk";
    const fetchMock = vi.fn(async () => json({ choices: [{ message: { content: '{"readable":true,"digits":"00060.0"}' } }] }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await readMeter("QUJD", "image/jpeg", "elec")).toMatchObject({ ok: true, reading: 60 });
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe("https://api.groq.com/openai/v1/chat/completions");
  });
});
