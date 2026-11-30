import { ChangeDetectorRef, Component } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AlertController, NavController, ToastController } from '@ionic/angular';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { Share } from '@capacitor/share';
import { LocalNotifications } from '@capacitor/local-notifications';
import QRCode from 'qrcode';
import { SitioTuristico } from '../../models/sitio.model';
import { Sitios } from '../../services/sitios';
import { Ubicacion } from '../../services/ubicacion';

@Component({
  selector: 'app-detalle',
  templateUrl: './detalle.page.html',
  styleUrls: ['./detalle.page.scss'],
  standalone: false
})
export class DetallePage {
  sitio: SitioTuristico | null = null;
  distanciaActualKm: number | null = null;
  qrDataUrl: string = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private navCtrl: NavController,
    private alertCtrl: AlertController,
    private toastCtrl: ToastController,
    private sitiosService: Sitios,
    private ubicacionService: Ubicacion,
    private cdr: ChangeDetectorRef
  ) {}

  // Se ejecuta cada vez que se entra a la página (también al volver de Editar)
  async ionViewWillEnter() {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.sitio = (await this.sitiosService.obtenerPorId(id)) ?? null;
    this.qrDataUrl = '';

    if (!this.sitio) {
      await this.mostrarToast('No se encontró el sitio');
      this.navCtrl.navigateBack('/tabs/explorar');
      return;
    }

    this.cdr.markForCheck(); // refresca la pantalla con los datos cargados
    this.calcularDistancia();
  }

  // Distancia real desde la ubicación actual (fórmula de Haversine del servicio)
  private async calcularDistancia() {
    if (!this.sitio?.latitud || !this.sitio?.longitud) {
      return;
    }
    try {
      const actual = await this.ubicacionService.obtenerUbicacionActual();
      this.distanciaActualKm = this.ubicacionService.calcularDistanciaKm(
        actual.latitud,
        actual.longitud,
        this.sitio.latitud,
        this.sitio.longitud
      );
    } catch {
      this.distanciaActualKm = null; // Sin GPS o sin permiso: no se muestra la distancia
    }
    this.cdr.markForCheck();
  }

  async alternarFavorito() {
    if (!this.sitio) return;

    this.sitio.favorito = await this.sitiosService.alternarFavorito(this.sitio.id);
    this.cdr.markForCheck();

    if (await this.sitiosService.obtenerHaptics()) {
      try {
        await Haptics.impact({ style: ImpactStyle.Medium });
      } catch {
        // En el navegador puede no haber vibración
      }
    }

    await this.mostrarToast(this.sitio.favorito ? 'Agregado a favoritos' : 'Quitado de favoritos');
  }

  abrirEnGoogleMaps() {
    if (!this.sitio) return;
    const url = `https://www.google.com/maps/search/?api=1&query=${this.sitio.latitud},${this.sitio.longitud}`;
    window.open(url, '_system');
  }

  async compartirSitio() {
    if (!this.sitio) return;

    const texto =
      `${this.sitio.nombre} (${this.sitio.categoria})\n` +
      `${this.sitio.descripcion}\n` +
      `Valoración: ${this.sitio.valoracion}/5\n` +
      `Horario: ${this.sitio.horario || 'No especificado'}`;
    const mapa = `https://www.google.com/maps/search/?api=1&query=${this.sitio.latitud},${this.sitio.longitud}`;

    try {
      const { value } = await Share.canShare();
      if (value) {
        await Share.share({
          title: this.sitio.nombre,
          text: texto,
          url: mapa,
          dialogTitle: 'Compartir sitio turístico'
        });
      } else {
        // Navegadores sin menú de compartir: se copia al portapapeles
        await navigator.clipboard.writeText(`${texto}\n${mapa}`);
        await this.mostrarToast('Información copiada al portapapeles');
      }
    } catch {
      // El usuario cerró el menú de compartir; no es un error
    }
  }

  async mostrarQR() {
    if (!this.sitio) return;

    // Si ya está visible, el botón lo oculta
    if (this.qrDataUrl) {
      this.qrDataUrl = '';
      return;
    }

    // Mismos campos que lee el escáner de la página Explorar (sin la foto, para que quepa)
    const datos = {
      nombre: this.sitio.nombre,
      descripcion: this.sitio.descripcion,
      categoria: this.sitio.categoria,
      valoracion: this.sitio.valoracion,
      horario: this.sitio.horario,
      costoEntrada: this.sitio.costoEntrada,
      latitud: this.sitio.latitud,
      longitud: this.sitio.longitud
    };

    try {
      this.qrDataUrl = await QRCode.toDataURL(JSON.stringify(datos), { width: 260, margin: 1 });
      this.cdr.markForCheck();
    } catch {
      await this.mostrarToast('No se pudo generar el código QR');
    }
  }

  async programarRecordatorio() {
    if (!this.sitio) return;

    try {
      const permiso = await LocalNotifications.requestPermissions();
      if (permiso.display !== 'granted') {
        await this.mostrarToast('Activa las notificaciones para usar recordatorios');
        return;
      }

      const alert = await this.alertCtrl.create({
        header: 'Recordatorio',
        message: '¿Cuándo quieres que te recordemos visitar este lugar?',
        inputs: [
          { type: 'radio', label: 'En 1 minuto (prueba)', value: 1, checked: true },
          { type: 'radio', label: 'En 1 hora', value: 60 },
          { type: 'radio', label: 'Mañana', value: 60 * 24 }
        ],
        buttons: [
          { text: 'Cancelar', role: 'cancel' },
          {
            text: 'Programar',
            handler: (minutos: number) => this.crearNotificacion(minutos)
          }
        ]
      });
      await alert.present();
    } catch {
      await this.mostrarToast('Los recordatorios no están disponibles en este dispositivo');
    }
  }

  private async crearNotificacion(minutos: number) {
    if (!this.sitio) return;

    await LocalNotifications.schedule({
      notifications: [
        {
          id: Math.floor(Date.now() % 2147483647), // el id debe ser un entero de 32 bits
          title: '¡Hora de explorar! 🗺️',
          body: `No olvides visitar ${this.sitio.nombre}`,
          schedule: { at: new Date(Date.now() + minutos * 60 * 1000) }
        }
      ]
    });

    await this.mostrarToast('Recordatorio programado');
  }

  editarSitio() {
    if (!this.sitio) return;
    this.router.navigate(['/editar', this.sitio.id]);
  }

  async confirmarEliminar() {
    if (!this.sitio) return;

    const alert = await this.alertCtrl.create({
      header: 'Eliminar sitio',
      message: `¿Seguro que quieres eliminar "${this.sitio.nombre}"? Esta acción no se puede deshacer.`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Eliminar',
          role: 'destructive',
          handler: async () => {
            await this.sitiosService.eliminar(this.sitio!.id);
            await this.mostrarToast('Sitio eliminado');
            this.navCtrl.navigateBack('/tabs/explorar');
          }
        }
      ]
    });
    await alert.present();
  }

  private async mostrarToast(mensaje: string) {
    const toast = await this.toastCtrl.create({ message: mensaje, duration: 2000, position: 'bottom' });
    await toast.present();
  }
}