import { ChangeDetectorRef, Component } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController, ToastController } from '@ionic/angular';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { SitioTuristico } from '../../models/sitio.model';
import { Sitios } from '../../services/sitios';

@Component({
  selector: 'app-favoritos',
  templateUrl: './favoritos.page.html',
  styleUrls: ['./favoritos.page.scss'],
  standalone: false
})
export class FavoritosPage {
  vistaActual: 'favoritos' | 'visitados' | 'ajustes' = 'favoritos';
  listaFavoritos: SitioTuristico[] = [];
  listaVisitados: SitioTuristico[] = [];

  modoOscuro: boolean = false;
  hapticsActivo: boolean = true;

  constructor(
    private router: Router,
    private alertCtrl: AlertController,
    private toastCtrl: ToastController,
    private sitiosService: Sitios,
    private cdr: ChangeDetectorRef
  ) {}

  // Se ejecuta cada vez que se abre la pestaña, así las listas siempre están al día
  async ionViewWillEnter() {
    await this.cargarListas();
    this.modoOscuro = await this.sitiosService.obtenerModoOscuro();
    document.body.classList.toggle('ion-palette-dark', this.modoOscuro);
    this.hapticsActivo = await this.sitiosService.obtenerHaptics();
    this.cdr.markForCheck(); // refresca la pantalla con los datos cargados
  }

  private async cargarListas() {
    const sitios = await this.sitiosService.obtenerTodos();
    this.listaFavoritos = sitios.filter(s => s.favorito);
    this.listaVisitados = sitios.filter(s => s.visitado);
    this.cdr.markForCheck();
  }

  abrirDetalle(id: number) {
    this.router.navigate(['/detalle', id]);
  }

  // Vibración fiable en Android: usa el motor directamente (vibrate)
  // y, si falla, prueba con impact. Los errores se muestran en consola.
  private async vibrar() {
    if (!this.hapticsActivo) return;
    try {
      await Haptics.vibrate({ duration: 150 });
    } catch (error) {
      console.error('Haptics.vibrate falló:', error);
      try {
        await Haptics.impact({ style: ImpactStyle.Heavy });
      } catch (error2) {
        console.error('Haptics.impact falló:', error2);
      }
    }
  }

  async quitarFavorito(event: Event, id: number) {
    event.stopPropagation(); // evita que también se abra el detalle

    await this.sitiosService.alternarFavorito(id);
    await this.vibrar();

    await this.cargarListas();
    await this.mostrarToast('Quitado de favoritos');
  }

  // Acepta el evento del toggle (usa el valor real del interruptor) o nada
  async cambiarModoOscuro(event?: any) {
    if (event?.detail?.checked !== undefined) {
      this.modoOscuro = event.detail.checked;
    }
    document.body.classList.toggle('ion-palette-dark', this.modoOscuro);
    await this.sitiosService.guardarModoOscuro(this.modoOscuro);
  }

  async cambiarHaptics(event?: any) {
    if (event?.detail?.checked !== undefined) {
      this.hapticsActivo = event.detail.checked;
    }
    await this.sitiosService.guardarHaptics(this.hapticsActivo);
    await this.vibrar(); // vibración de prueba al activarlo
  }

  async confirmarLimpiarDatos() {
    const alert = await this.alertCtrl.create({
      header: 'Restablecer guía',
      message: 'Se borrarán todos los sitios, favoritos y ajustes guardados en este dispositivo. ¿Deseas continuar?',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Borrar todo',
          role: 'destructive',
          handler: () => this.limpiarDatos()
        }
      ]
    });
    await alert.present();
  }

  private async limpiarDatos() {
    // Primero se eliminan las fotos guardadas en Filesystem, luego todo lo demás
    const sitios = await this.sitiosService.obtenerTodos();
    for (const sitio of sitios) {
      await this.sitiosService.eliminar(sitio.id);
    }
    await this.sitiosService.limpiarTodo();

    // Volver a los valores por defecto
    this.modoOscuro = false;
    this.hapticsActivo = true;
    document.body.classList.remove('ion-palette-dark');
    this.listaFavoritos = [];
    this.listaVisitados = [];
    this.cdr.markForCheck();

    await this.mostrarToast('La guía local fue restablecida');
  }

  private async mostrarToast(mensaje: string) {
    const toast = await this.toastCtrl.create({ message: mensaje, duration: 2000, position: 'bottom' });
    await toast.present();
  }
}