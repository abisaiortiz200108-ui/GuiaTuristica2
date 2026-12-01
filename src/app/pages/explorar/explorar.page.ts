import { ChangeDetectorRef, Component, NgZone, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';
import { AlertController, ToastController } from '@ionic/angular';
import { BarcodeScanner } from '@capacitor-mlkit/barcode-scanning';
import { SitioTuristico } from '../../models/sitio.model';
import { Sitios } from '../../services/sitios';
import { Ubicacion } from '../../services/ubicacion';

@Component({
  selector: 'app-explorar',
  templateUrl: './explorar.page.html',
  styleUrls: ['./explorar.page.scss'],
  standalone: false
})
export class ExplorarPage implements OnInit, OnDestroy {
  private navSub?: Subscription;
  textoBusqueda: string = '';
  categoriaSeleccionada: string = 'Todas';
  ordenPor: 'distancia' | 'valoracion' = 'distancia';
  sitiosFiltrados: SitioTuristico[] = [];

  private todos: SitioTuristico[] = [];

  constructor(
    private sitiosService: Sitios,
    private ubicacionService: Ubicacion,
    private route: ActivatedRoute,
    private router: Router,
    private alertCtrl: AlertController,
    private toastCtrl: ToastController,
    private zone: NgZone,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {
    // Al terminar CUALQUIER navegación, recargar el listado (no depende del nombre de la ruta)
    this.navSub = this.router.events
      .pipe(filter(e => e instanceof NavigationEnd))
      .subscribe((e: any) => {
        const url: string = e.urlAfterRedirects || e.url || '';
        if (url.includes('explorar')) {
          // Parámetros enviados desde Inicio (categoría / orden), leídos de la URL nueva
          const q = this.router.parseUrl(url).queryParams;
          if (q['categoria']) this.categoriaSeleccionada = q['categoria'];
          if (q['orden'] === 'distancia' || q['orden'] === 'valoracion') this.ordenPor = q['orden'];
        }
        this.zone.run(async () => {
          await this.cargarSitios();
          this.cdr.detectChanges();
        });
      });

    // Carga inicial al crearse la página
    this.cargarSitios().then(() => this.cdr.detectChanges());
  }

  ngOnDestroy() {
    this.navSub?.unsubscribe();
  }

  async ionViewWillEnter() {
    // Parámetros enviados desde Inicio (solo si vienen)
    const params = this.route.snapshot.queryParamMap;
    const cat = params.get('categoria');
    const orden = params.get('orden');
    if (cat) this.categoriaSeleccionada = cat;
    if (orden === 'distancia' || orden === 'valoracion') this.ordenPor = orden;

    await this.cargarSitios();
    this.cdr.detectChanges();
  }

  private async cargarSitios() {
    this.todos = await this.sitiosService.obtenerTodos();

    // Última ubicación que guardó Inicio (o el servicio, si Módulo 1 la expone)
    const pos = (this.ubicacionService as any).ultimaUbicacion as
      { latitud: number; longitud: number } | undefined;
    if (pos) {
      this.todos.forEach(s => {
        s.distanciaKm = this.ubicacionService.calcularDistanciaKm(
          pos.latitud, pos.longitud, s.latitud, s.longitud
        );
      });
    }

    this.aplicarFiltros();
  }

  aplicarFiltros() {
    const texto = (this.textoBusqueda || '').trim().toLowerCase();

    const resultado = this.todos.filter(s => {
      const okCategoria =
        this.categoriaSeleccionada === 'Todas' || s.categoria === this.categoriaSeleccionada;
      const okTexto =
        !texto ||
        s.nombre.toLowerCase().includes(texto) ||
        s.descripcion.toLowerCase().includes(texto);
      return okCategoria && okTexto;
    });

    this.sitiosFiltrados = this.ordenar(resultado);
  }

  cambiarOrden(criterio: 'distancia' | 'valoracion') {
    this.ordenPor = criterio;
    this.sitiosFiltrados = this.ordenar([...this.sitiosFiltrados]);
  }

  private ordenar(lista: SitioTuristico[]): SitioTuristico[] {
    if (this.ordenPor === 'distancia') {
      return lista.sort((a, b) => (a.distanciaKm ?? Infinity) - (b.distanciaKm ?? Infinity));
    }
    return lista.sort((a, b) => b.valoracion - a.valoracion);
  }

  abrirDetalle(id: number) {
    this.router.navigate(['/detalle', id]);
  }

  editarSitio(id: number) {
    this.router.navigate(['/editar', id]);
  }

  async confirmarEliminar(sitio: SitioTuristico) {
    const alert = await this.alertCtrl.create({
      header: '¿Eliminar sitio?',
      message: `Se eliminará "${sitio.nombre}" de forma permanente.`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Eliminar',
          role: 'destructive',
          handler: async () => {
            await this.sitiosService.eliminar(sitio.id);
            await this.cargarSitios();
            this.mostrarToast('Sitio eliminado correctamente');
          }
        }
      ]
    });
    await alert.present();
  }

  async escanearQR() {
    try {
      const soporte = await BarcodeScanner.isSupported();
      if (!soporte.supported) {
        return this.mostrarToast('Este dispositivo no soporta el escáner QR');
      }

      const permisos = await BarcodeScanner.requestPermissions();
      if (permisos.camera !== 'granted' && permisos.camera !== 'limited') {
        return this.mostrarToast('Se necesita permiso de cámara para escanear');
      }

      const { barcodes } = await BarcodeScanner.scan();
      if (!barcodes.length) return;

      const datos = JSON.parse(barcodes[0].rawValue ?? '{}');
      if (!datos.nombre || !datos.categoria || !datos.descripcion) {
        throw new Error('QR incompleto');
      }

      const nuevo = {
        id: Date.now(),
        nombre: datos.nombre,
        descripcion: datos.descripcion,
        categoria: datos.categoria,
        valoracion: Number(datos.valoracion) || 1,
        horario: datos.horario || 'No especificado',
        costoEntrada: String(datos.costoEntrada ?? '').trim() || 'No especificado',
        favorito: false,
        visitado: false,
        fotoPath: '',
        latitud: Number(datos.latitud) || 0,
        longitud: Number(datos.longitud) || 0,
        precision: 0,
        fechaRegistro: new Date().toISOString()
      } as SitioTuristico;

      const ok = await this.sitiosService.guardar(nuevo);
      if (ok) {
        await this.cargarSitios();
        this.mostrarToast('Sitio importado correctamente');
      } else {
        this.mostrarToast('Ya existe un sitio registrado con ese nombre');
      }
    } catch (e) {
      this.mostrarToast('El código QR no es válido para esta app');
    }
  }

  private async mostrarToast(mensaje: string) {
    const toast = await this.toastCtrl.create({ message: mensaje, duration: 2200, position: 'bottom' });
    await toast.present();
  }
}