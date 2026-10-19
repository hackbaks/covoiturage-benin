import { contentDisposition, detectFileType, extensionOf, mimeForKey } from './file-signature';

const bytes = (...b: number[]) => Uint8Array.from(b);

describe('detectFileType', () => {
  it('reconnaît JPEG, PNG et PDF par leur signature', () => {
    expect(detectFileType(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0))).toBe('image/jpeg');
    expect(detectFileType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe('image/png');
    expect(detectFileType(Buffer.from('%PDF-1.7\n'))).toBe('application/pdf');
  });

  it('refuse du HTML, du SVG ou un exécutable déguisé en image', () => {
    expect(detectFileType(Buffer.from('<html><script>alert(1)</script>'))).toBeNull();
    expect(detectFileType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg">'))).toBeNull();
    expect(detectFileType(Buffer.from('MZ\x90\x00'))).toBeNull();
  });

  it('refuse un contenu vide ou trop court', () => {
    expect(detectFileType(bytes())).toBeNull();
    expect(detectFileType(bytes(0xff, 0xd8))).toBeNull();
    expect(detectFileType(bytes(0x89, 0x50, 0x4e))).toBeNull();
  });
});

describe('extensions et en-têtes de téléchargement', () => {
  it('déduit le type de la clé de stockage', () => {
    expect(extensionOf('identity/u/abc.JPG')).toBe('jpg');
    expect(mimeForKey('identity/u/abc.pdf')).toBe('application/pdf');
    expect(mimeForKey('x/y.png')).toBe('image/png');
    expect(mimeForKey('x/y.html')).toBe('application/octet-stream');
    expect(mimeForKey('sans-extension')).toBe('application/octet-stream');
  });

  it('impose un téléchargement avec un nom neutre', () => {
    expect(contentDisposition('identity/u/abc.pdf')).toBe('attachment; filename="document.pdf"');
    expect(contentDisposition('x/y.exe')).toBe('attachment; filename="document.bin"');
  });
});
