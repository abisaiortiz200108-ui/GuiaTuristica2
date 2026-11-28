import { Injectable } from '@angular/core';
import { Preferences } from '@capacitor/preferences';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Capacitor } from '@capacitor/core';
import { SitioTuristico } from '../models/sitio.model';

@Injectable({
  providedIn: 'root'
})
export class Sitios {
  private readonly CLAVE_SITIOS = 'sitios_turisticos';
  private readonly CLAVE_MODO_OSCURO = 'preferencia_modo_oscuro';
  private readonly CLAVE_HAPTICS = 'preferencia_haptics';

  constructor() {}

  async obtenerTodos(): Promise<SitioTuristico[]> {
    const { value } = await Preferences.get({ key: this.CLAVE_SITIOS });
    if (!value) {
      return [];
    }
    try {
      return JSON.parse(value) as SitioTuristico[];
    } catch (error) {
      console.error('Error al parsear sitios turísticos:', error);
      return [];
    }
  }

  async obtenerPorId(id: number): Promise<SitioTuristico | undefined> {
    const sitios = await this.obtenerTodos();
    return sitios.find(sitio => sitio.id === id);
  }

  async guardar(sitio: SitioTuristico): Promise<boolean> {
    const sitios = await this.obtenerTodos();
    const nombreNormalizado = sitio.nombre.trim().toLowerCase();

    const existeDuplicado = sitios.some(
      s => s.nombre.trim().toLowerCase() === nombreNormalizado
    );

    if (existeDuplicado) {
      return false;
    }

    sitios.push(sitio);
    await this.guardarLista(sitios);
    return true;
  }

  async actualizar(sitio: SitioTuristico): Promise<boolean> {
    const sitios = await this.obtenerTodos();
    const indice = sitios.findIndex(s => s.id === sitio.id);

    if (indice === -1) {
      return false;
    }

    const nombreNormalizado = sitio.nombre.trim().toLowerCase();
    const existeChoque = sitios.some(
      s => s.id !== sitio.id && s.nombre.trim().toLowerCase() === nombreNormalizado
    );

    if (existeChoque) {
      return false;
    }

    sitios[indice] = sitio;
    await this.guardarLista(sitios);
    return true;
  }

  async alternarFavorito(id: number): Promise<boolean> {
    const sitios = await this.obtenerTodos();
    const indice = sitios.findIndex(s => s.id === id);

    if (indice === -1) {
      return false;
    }

    sitios[indice].favorito = !sitios[indice].favorito;
    await this.guardarLista(sitios);
    return sitios[indice].favorito;
  }

  async eliminar(id: number): Promise<void> {
    const sitios = await this.obtenerTodos();
    const sitioAEliminar = sitios.find(s => s.id === id);

    if (sitioAEliminar?.fotoPath && !sitioAEliminar.fotoPath.startsWith('data:image')) {
      const partes = sitioAEliminar.fotoPath.split('/');
      const nombreArchivo = partes[partes.length - 1];

      if (nombreArchivo) {
        try {
          await Filesystem.deleteFile({
            path: nombreArchivo,
            directory: Directory.Data
          });
        } catch (error) {
          console.warn('No se pudo eliminar el archivo local en Filesystem:', error);
        }
      }
    }

    const sitiosFiltrados = sitios.filter(s => s.id !== id);
    await this.guardarLista(sitiosFiltrados);
  }

  private async guardarLista(sitios: SitioTuristico[]): Promise<void> {
    await Preferences.set({
      key: this.CLAVE_SITIOS,
      value: JSON.stringify(sitios)
    });
  }

  async guardarFotoLocal(base64Data: string): Promise<string> {
    if (!Capacitor.isNativePlatform()) {
      return base64Data.startsWith('data:image')
        ? base64Data
        : `data:image/jpeg;base64,${base64Data}`;
    }

    const base64Puro = base64Data.includes(',')
      ? base64Data.split(',')[1]
      : base64Data;

    const nombreArchivo = `sitio_${Date.now()}.jpeg`;

    const resultado = await Filesystem.writeFile({
      path: nombreArchivo,
      data: base64Puro,
      directory: Directory.Data
    });

    return Capacitor.convertFileSrc(resultado.uri);
  }

  async obtenerModoOscuro(): Promise<boolean> {
    const { value } = await Preferences.get({ key: this.CLAVE_MODO_OSCURO });
    return value === 'true';
  }

  async guardarModoOscuro(activo: boolean): Promise<void> {
    await Preferences.set({
      key: this.CLAVE_MODO_OSCURO,
      value: String(activo)
    });
  }

  async obtenerHaptics(): Promise<boolean> {
    const { value } = await Preferences.get({ key: this.CLAVE_HAPTICS });
    return value === null ? true : value === 'true';
  }

  async guardarHaptics(activo: boolean): Promise<void> {
    await Preferences.set({
      key: this.CLAVE_HAPTICS,
      value: String(activo)
    });
  }

  async limpiarTodo(): Promise<void> {
    await Preferences.clear();
  }
}


// import { Service } from '@angular/core';

// @Service()
// export class Sitios {
// }
