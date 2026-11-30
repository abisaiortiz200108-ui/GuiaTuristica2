import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import {  AlertController, LoadingController, NavController, ToastController } from '@ionic/angular';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { SitioTuristico } from '../../models/sitio.model';
import { Sitios } from '../../services/sitios';
import { Ubicacion } from '../../services/ubicacion';

@Component({
  selector: 'app-sitio-form',
  templateUrl: './sitio-form.page.html',
  styleUrls: ['./sitio-form.page.scss'],
  standalone: false
})
export class SitioFormPage implements OnInit {
  modoEdicion: boolean = false;
  private sitioIdEdicion?: number;
  private favoritoOriginal: boolean = false;
  private fechaRegistroOriginal?: string;

  nombre: string = '';
  categoria: string = '';
  horario: string = '';
  
  horaApertura: string = '08:00';
  horaCierre: string = '18:00';

  costoEntrada: string = '';
  descripcion: string = '';
  valoracion: number = 5;
  visitado: boolean = false;
  fotoPath: string = '';

  latitud: number = 0;
  longitud: number = 0;
  precision: number = 0;
  cargandoUbicacion: boolean = false;

  constructor(
    private route: ActivatedRoute,
    private navCtrl: NavController,
    private toastCtrl: ToastController,
    private loadingCtrl: LoadingController,
    private alertCtrl: AlertController,
    private sitiosService: Sitios,
    private ubicacionService: Ubicacion
  ) {}

  async ngOnInit() {
    const paramId = this.route.snapshot.paramMap.get('id');
    if (paramId) {
      const id = Number(paramId);
      if (!Number.isNaN(id)) {
        await this.cargarSitioParaEdicion(id);
      }
    }
  }

    ionViewWillEnter() {
    if (!this.route.snapshot.paramMap.get('id')) {
      this.modoEdicion = false;
      this.limpiarFormulario();
    }
  }

  private async cargarSitioParaEdicion(id: number) {
    const sitio = await this.sitiosService.obtenerPorId(id);
    if (!sitio) {
      await this.mostrarToast('No se encontró el sitio turístico solicitado.', 'warning');
      this.navCtrl.back();
      return;
    }

    this.modoEdicion = true;
    this.sitioIdEdicion = sitio.id;
    this.favoritoOriginal = sitio.favorito;
    this.fechaRegistroOriginal = sitio.fechaRegistro;

    this.nombre = sitio.nombre;
    this.categoria = sitio.categoria;
    this.horario = sitio.horario;
    this.costoEntrada = sitio.costoEntrada;
    this.descripcion = sitio.descripcion;
    this.valoracion = sitio.valoracion;
    this.visitado = sitio.visitado;
    this.fotoPath = sitio.fotoPath;
    this.latitud = sitio.latitud;
    this.longitud = sitio.longitud;
    this.precision = sitio.precision;
  }

 
  onHoraAperturaChange(event: any) {
    const normalizada = this.normalizarHora24(event?.detail?.value);
    if (!normalizada) return;

    this.horaApertura = normalizada;
    this.actualizarRangoHorario();
  }

  onHoraCierreChange(event: any) {
    const normalizada = this.normalizarHora24(event?.detail?.value);
    if (!normalizada) return;

    this.horaCierre = normalizada;
    this.actualizarRangoHorario();
  }

  private actualizarRangoHorario() {
    const inicio = this.formatearHora12h(this.horaApertura);
    const fin = this.formatearHora12h(this.horaCierre);
    this.horario = `${inicio} - ${fin}`;
  }

  private normalizarHora24(valor: any): string | null {
    if (!valor) return null;

    const parteHora = String(valor).includes('T')
      ? String(valor).split('T')[1]
      : String(valor);

    const [horasStr, minutosStr] = parteHora.split(':');
    const horas = Number(horasStr);
    const minutos = minutosStr ? minutosStr.slice(0, 2) : '00';

    if (Number.isNaN(horas)) return null;
    return `${String(horas).padStart(2, '0')}:${minutos}`;
  }

  private formatearHora12h(hora24: string): string {
    const [horasStr, minutosStr] = hora24.split(':');
    const horas = Number(horasStr);
    const minutos = minutosStr || '00';

    const periodo = horas >= 12 ? 'PM' : 'AM';
    const hora12 = horas % 12 === 0 ? 12 : horas % 12;
    return `${hora12}:${minutos} ${periodo}`;
  }

  async tomarFoto() {
    await this.capturarYGuardarFoto(CameraSource.Camera);
  }

  async seleccionarDeGaleria() {
    await this.capturarYGuardarFoto(CameraSource.Photos);
  }

  private async capturarYGuardarFoto(source: CameraSource) {
    try {
      const imagen = await Camera.getPhoto({
        quality: 65,
        width: 1024,
        allowEditing: false,
        resultType: CameraResultType.Base64,
        source
      });

      if (!imagen.base64String) {
        await this.mostrarToast('No se pudo obtener la imagen.', 'warning');
        return;
      }

      const dataUrl = `data:image/${imagen.format || 'jpeg'};base64,${imagen.base64String}`;
      this.fotoPath = await this.sitiosService.guardarFotoLocal(dataUrl);
      await this.mostrarToast('Fotografía guardada correctamente.', 'success');
    } catch (error: any) {
      const mensaje = String(error?.message || error || '').toLowerCase();
      if (mensaje.includes('cancel') || mensaje.includes('no image')) {
        return;
      }
      console.error('Error al capturar fotografía:', error);
      await this.mostrarToast('Error al acceder a la cámara o galería.', 'danger');
    }
  }

  async obtenerCoordenadasGPS() {
    this.cargandoUbicacion = true;
    const loading = await this.loadingCtrl.create({
      message: 'Obteniendo ubicación GPS...',
      spinner: 'crescent'
    });
    await loading.present();

    try {
      const coords = await this.ubicacionService.obtenerUbicacionActual();
      this.latitud = coords.latitud;
      this.longitud = coords.longitud;
      this.precision = coords.precision;
      await this.mostrarToast('Ubicación GPS capturada.', 'success');
    } catch (error: any) {
      console.error('Error al obtener GPS:', error);

      const alert = await this.alertCtrl.create({
      header: 'Error de ubicación',
       message: error?.message || 'No se pudo obtener la ubicación GPS. Verifica los permisos.',
        buttons: [
    {
      text: 'Cancelar',
      role: 'cancel'
    },
    {
      text: 'Reintentar',
      handler: () => {
        this.obtenerCoordenadasGPS();
      }
    }
  ]
});

await alert.present();

    } finally {
      this.cargandoUbicacion = false;
      await loading.dismiss();
    }
  }

  async guardarSitio() {
    const nombreLimpio = this.nombre.trim();
    const descripcionLimpia = this.descripcion.trim();

    if (!nombreLimpio) {
      await this.mostrarToast('Ingresa el nombre del sitio turístico.', 'warning');
      return;
    }

    if (!this.categoria) {
      await this.mostrarToast('Selecciona una categoría.', 'warning');
      return;
    }

    if (!descripcionLimpia) {
      await this.mostrarToast('Ingresa una descripción del sitio.', 'warning');
      return;
    }

    if (this.valoracion < 1 || this.valoracion > 5) {
     await this.mostrarToast(
      'La valoración debe estar entre 1 y 5 estrellas.',
      'warning'
      );
     return;
   }

    if (!this.fotoPath) {
      await this.mostrarToast('Agrega una fotografía del sitio.', 'warning');
      return;
    }

    if (this.latitud === 0) {
      await this.mostrarToast('Captura las coordenadas GPS del sitio.', 'warning');
      return;
    }

    // 3. Asegura que horario tenga el rango formado por apertura y cierre si no se tocó antes
    if (!this.horario.trim()) {
      this.actualizarRangoHorario();
    }

    const sitioData: SitioTuristico = {
      id: this.modoEdicion && this.sitioIdEdicion ? this.sitioIdEdicion : Date.now(),
      nombre: nombreLimpio,
      descripcion: descripcionLimpia,
      categoria: this.categoria,
      valoracion: this.valoracion,
      horario: this.horario.trim() || 'No especificado',
      costoEntrada: this.costoEntrada.trim() || 'No especificado',
      favorito: this.modoEdicion ? this.favoritoOriginal : false,
      visitado: this.visitado,
      fotoPath: this.fotoPath,
      latitud: this.latitud,
      longitud: this.longitud,
      precision: this.precision,
      fechaRegistro: this.modoEdicion && this.fechaRegistroOriginal
        ? this.fechaRegistroOriginal
        : new Date().toISOString()
    };

    if (this.modoEdicion) {
      const actualizado = await this.sitiosService.actualizar(sitioData);
      if (!actualizado) {
        await this.mostrarToast('Ya existe otro sitio con ese nombre.', 'warning');
        return;
      }
      await this.mostrarToast('Sitio turístico actualizado.', 'success');
    } else {
      const guardado = await this.sitiosService.guardar(sitioData);
      if (!guardado) {
        await this.mostrarToast('Ya existe un sitio registrado con ese nombre.', 'warning');
        return;
      }
      await this.mostrarToast('Sitio turístico guardado.', 'success');
    }

    this.limpiarFormulario();

    this.navCtrl.navigateRoot('/tabs/explorar');
  }

  private async mostrarToast(message: string, color: 'success' | 'warning' | 'danger') {
    const toast = await this.toastCtrl.create({
      message,
      duration: 2200,
      position: 'bottom',
      color
    });
    await toast.present();
  }
  
  private limpiarFormulario() {
  this.nombre = '';
  this.categoria = '';
  this.horario = '';
  this.horaApertura = '08:00';
  this.horaCierre = '18:00';
  this.costoEntrada = '';
  this.descripcion = '';
  this.valoracion = 5;
  this.visitado = false;
  this.fotoPath = '';
  this.latitud = 0;
  this.longitud = 0;
  this.precision = 0;
    this.modoEdicion = false;
    this.sitioIdEdicion = undefined;
    this.favoritoOriginal = false;
    this.fechaRegistroOriginal = undefined;
}

}



// import { Component, OnInit } from '@angular/core';

// @Component({
//   selector: 'app-sitio-form',
//   templateUrl: './sitio-form.page.html',
//   styleUrls: ['./sitio-form.page.scss'],
//   standalone: false
// })
// export class SitioFormPage implements OnInit {
//   modoEdicion: boolean = false;

//   nombre: string = '';
//   categoria: string = '';
//   horario: string = '';
//   costoEntrada: string = '';
//   descripcion: string = '';
//   valoracion: number = 5;
//   visitado: boolean = false;
//   fotoPath: string = '';

//   latitud: number = 0;
//   longitud: number = 0;
//   precision: number = 0;
//   cargandoUbicacion: boolean = false;

//   constructor() {}

//   ngOnInit() {
//     // TODO: Revisar si llega parámetro :id para cargar datos en modoEdicion
//   }

//   tomarFoto() {
//     // TODO: Capturar fotografía con @capacitor/camera y guardar con Filesystem
//   }

//   seleccionarDeGaleria() {
//     // TODO: Elegir fotografía desde galería y guardar con Filesystem
//   }

//   obtenerCoordenadasGPS() {
//     // TODO: Solicitar permisos GPS, mostrar Loading y capturar latitud, longitud y precisión
//   }

//   guardarSitio() {
//     // TODO: Validar campos obligatorios, evitar duplicados y guardar o actualizar en SitiosService
//   }
// }