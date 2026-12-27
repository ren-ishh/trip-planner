import { Directory, File, Paths } from 'expo-file-system';
import { Image } from 'react-native';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { randomUUID } from 'expo-crypto';
import { requireOptionalNativeModule } from 'expo';
import type { Ticket } from './journey';

const vault = new Directory(Paths.document, 'vault');
const reader = requireOptionalNativeModule<{
  page(name: string, index: number): Promise<{ count: number; data: string }>;
}>('WayfinderPdf');
export const ticketFile = (t: Ticket) => new File(vault, t.id + '.' + t.ext);
export const available = (t: Ticket) => ticketFile(t).exists && ticketFile(t).size > 0;

export async function renderPdf(ticket: Ticket, page: number) {
  if (!reader) throw Error('Update the app to view PDF tickets.');
  return reader.page(ticket.id + '.pdf', page);
}

export async function importTicket(parent: string, label: string) {
  const picked = await File.pickFileAsync({
    mimeTypes: ['application/pdf', 'image/jpeg', 'image/png'],
  });
  if (picked.canceled) return;
  return importLocalTicket(picked.result,parent,label);
}

export async function importLocalTicket(input:File,parent:string,label:string,originalName?:string) {
  const limit = 15 * 1024 * 1024;
  if (input.size > limit) throw Error('Choose a file under 15 MB.');
  const bytes = await input.bytes();
  if (bytes.length > limit) throw Error('Choose a smaller file.');
  const ext =
    bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46
      ? 'pdf'
      : bytes[0] === 0xff && bytes[1] === 0xd8
        ? 'jpg'
        : bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
          ? 'png'
          : null;
  if (!ext) throw Error('Use an unlocked PDF, JPG or PNG.');
  const ticket: Ticket = {
    id: randomUUID(),
    parent,
    label,
    name: (originalName || input.name || label).slice(0,180),
    ext,
    is_private: true,
  };
  vault.create({ idempotent: true, intermediates: true });
  const target = ticketFile(ticket);
  try {
    await target.write(bytes);
    if (!target.exists || !target.size || target.size > limit) throw Error();
    if (ext === 'pdf') await renderPdf(ticket, 0);
    else if (target.size > 2*1024*1024) {
      // Compress a separate temporary image, retain the original local copy if
      // compression is unavailable or larger. PNG remains PNG for screenshots.
      let temp: File|undefined;
      try {
        const dimensions=await Image.getSize(target.uri);
        const context=ImageManipulator.manipulate(target.uri);
        const scale=Math.min(1,2400/Math.max(dimensions.width,dimensions.height));
        if(scale<1)context.resize({width:Math.max(1,Math.round(dimensions.width*scale))});
        const rendering=await context.renderAsync();
        const result=await rendering.saveAsync({compress:0.92,format:ext==='png'?SaveFormat.PNG:SaveFormat.JPEG});
        temp=new File(result.uri);
        if(temp.exists&&temp.size>0&&temp.size<target.size) {
          const compact=await temp.bytes();
          await target.write(compact);
        }
      }catch{
        // A failed write must not leave a damaged private copy.
        await target.write(bytes);
      }
      finally{try{if(temp?.exists)temp.delete();}catch{/* cache cleanup best effort */}}
    }
    return ticket;
  } catch {
    if (target.exists) target.delete();
    throw Error('Couldn’t open the copy. Use an unlocked PDF or image under 15 MB.');
  }
}

export function discardTickets(tickets: Ticket[]) {
  for (const t of tickets) {
    const file = ticketFile(t);
    if (file.exists) file.delete();
  }
}
