'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { listarCuentasDemo } from '../services/autenticacionService';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import {
  iniciarSesionDemoThunk,
  iniciarSesionThunk,
  limpiarErrorSesion,
  registrarYAutenticarThunk,
} from '../store/slices/sesionSlice';
import type { Cooperativa, CuentaDemoPublica } from '../types/dominio';
import estilos from './FeriaAndinaApp.module.css';

export interface PantallaAccesoProps {
  readonly cooperativas: readonly Cooperativa[];
  readonly urlBaseApi?: string;
}

type ModoFormulario = 'login' | 'registro';

export function PantallaAcceso({ cooperativas, urlBaseApi }: PantallaAccesoProps) {
  const dispatch = useAppDispatch();
  const { estado, error } = useAppSelector((state) => state.sesion);

  const [cuentasDemo, setCuentasDemo] = useState<readonly CuentaDemoPublica[]>([]);
  const [modoFormulario, setModoFormulario] = useState<ModoFormulario>('login');
  const [correo, setCorreo] = useState<string>('');
  const [contrasena, setContrasena] = useState<string>('');
  const [nombre, setNombre] = useState<string>('');
  const [rolRegistro, setRolRegistro] = useState<'comprador' | 'cooperativa'>('comprador');
  const [cooperativaRegistroId, setCooperativaRegistroId] = useState<string>(
    cooperativas[0]?.id ?? '',
  );

  useEffect(() => {
    const controlador = new AbortController();
    void listarCuentasDemo(urlBaseApi, controlador.signal)
      .then((lista) => {
        setCuentasDemo(lista);
      })
      .catch(() => {
        // Si está en producción o sin cuentas demo, mantiene ingreso manual.
      });

    return () => {
      controlador.abort();
    };
  }, [urlBaseApi]);

  useEffect(() => {
    if (!cooperativaRegistroId && cooperativas[0]) {
      setCooperativaRegistroId(cooperativas[0].id);
    }
  }, [cooperativaRegistroId, cooperativas]);

  const cooperativasDemo = cuentasDemo.filter((c) => c.rol === 'cooperativa');
  const compradoresDemo = cuentasDemo.filter((c) => c.rol === 'comprador');
  const cargando = estado === 'loading';

  const manejarIngresoDemo = (correoDemo: string): void => {
    void dispatch(
      iniciarSesionDemoThunk({
        correo: correoDemo,
        ...(urlBaseApi ? { urlBaseApi } : {}),
      }),
    );
  };

  const manejarEnvioManual = (evento: FormEvent<HTMLFormElement>): void => {
    evento.preventDefault();
    if (modoFormulario === 'login') {
      void dispatch(
        iniciarSesionThunk({
          correo,
          contrasena,
          ...(urlBaseApi ? { urlBaseApi } : {}),
        }),
      );
      return;
    }

    void dispatch(
      registrarYAutenticarThunk({
        datos: {
          correo,
          nombre,
          contrasena,
          rol: rolRegistro,
          cooperativaId: rolRegistro === 'cooperativa' ? cooperativaRegistroId || null : null,
        },
        ...(urlBaseApi ? { urlBaseApi } : {}),
      }),
    );
  };

  return (
    <div className={estilos['grillaAcceso'] ?? 'grillaAcceso'}>
      <section className={estilos['panelEditorial'] ?? 'panelEditorial'}>
        <div>
          <span className={estilos['etiquetaEditorial'] ?? 'etiquetaEditorial'}>
            Comercio Justo · NOA
          </span>
          <h2 className={estilos['tituloEditorial'] ?? 'tituloEditorial'}>
            Del productor andino a tu mesa, con trazabilidad y compra segura
          </h2>
          <p className={estilos['textoEditorial'] ?? 'textoEditorial'}>
            Conecta directamente con cooperativas regionales de Quebrada, Puna y Valles Calchaquíes.
            Cada pedido verifica stock en tiempo real y protege tu sesión con autenticación firmada.
          </p>
        </div>

        <ul className={estilos['listaGarantias'] ?? 'listaGarantias'}>
          <li className={estilos['itemGarantia'] ?? 'itemGarantia'}>
            <strong>Precios blindados en servidor:</strong> el total se recalcula en MySQL en
            centavos exactos, impidiendo alteraciones desde el navegador.
          </li>
          <li className={estilos['itemGarantia'] ?? 'itemGarantia'}>
            <strong>Control transaccional de stock:</strong> bloqueo de filas{' '}
            <code>SELECT ... FOR UPDATE</code> contra sobreventas simultáneas.
          </li>
          <li className={estilos['itemGarantia'] ?? 'itemGarantia'}>
            <strong>Seguridad bcrypt + JWT HS256:</strong> contraseñas con factor de costo 12 y
            control estricto de permisos por cooperativa.
          </li>
        </ul>
      </section>

      <section
        className={estilos['tarjetaAcceso'] ?? 'tarjetaAcceso'}
        aria-label="Acceso a Feria Andina"
      >
        <div>
          <h2 className={estilos['tituloAcceso'] ?? 'tituloAcceso'}>Ingresa a Feria Andina</h2>
          <p className={estilos['subtituloAcceso'] ?? 'subtituloAcceso'}>
            Selecciona un perfil rápido de prueba o accede con tus credenciales.
          </p>
        </div>

        {error ? (
          <div role="alert" className={estilos['alertaError'] ?? 'alertaError'}>
            {error}
          </div>
        ) : null}

        {cooperativasDemo.length > 0 ? (
          <div>
            <p className={estilos['tituloSeccionDemo'] ?? 'tituloSeccionDemo'}>
              Cooperativas Regionales
            </p>
            <div className={estilos['listaCooperativasDemo'] ?? 'listaCooperativasDemo'}>
              {cooperativasDemo.map((cuenta) => (
                <button
                  key={cuenta.correo}
                  type="button"
                  disabled={cargando}
                  className={estilos['botonDemoCoop'] ?? 'botonDemoCoop'}
                  onClick={() => manejarIngresoDemo(cuenta.correo)}
                >
                  <span>
                    <span className={estilos['nombreDemo'] ?? 'nombreDemo'}>
                      Cooperativa · {cuenta.nombre}
                    </span>
                    <span className={estilos['detalleDemo'] ?? 'detalleDemo'}>
                      {cuenta.correo}
                    </span>
                  </span>
                  {cuenta.region ? (
                    <span className={estilos['insigniaRegionDemo'] ?? 'insigniaRegionDemo'}>
                      {cuenta.region}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {compradoresDemo.length > 0 ? (
          <div>
            <p className={estilos['tituloSeccionDemo'] ?? 'tituloSeccionDemo'}>Compradores</p>
            <div className={estilos['grillaCompradoresDemo'] ?? 'grillaCompradoresDemo'}>
              {compradoresDemo.map((cuenta) => (
                <button
                  key={cuenta.correo}
                  type="button"
                  disabled={cargando}
                  className={estilos['botonDemoComprador'] ?? 'botonDemoComprador'}
                  onClick={() => manejarIngresoDemo(cuenta.correo)}
                >
                  <span className={estilos['nombreDemo'] ?? 'nombreDemo'}>{cuenta.nombre}</span>
                  <span className={estilos['detalleDemo'] ?? 'detalleDemo'}>
                    Comprador · {cuenta.correo}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div className={estilos['separadorManual'] ?? 'separadorManual'}>o acceso con cuenta</div>

        <div className={estilos['pestanasModo'] ?? 'pestanasModo'}>
          <button
            type="button"
            className={
              modoFormulario === 'login'
                ? (estilos['botonPestanaActiva'] ?? 'botonPestanaActiva')
                : (estilos['botonPestana'] ?? 'botonPestana')
            }
            onClick={() => {
              dispatch(limpiarErrorSesion());
              setModoFormulario('login');
            }}
          >
            Iniciar sesión
          </button>
          <button
            type="button"
            className={
              modoFormulario === 'registro'
                ? (estilos['botonPestanaActiva'] ?? 'botonPestanaActiva')
                : (estilos['botonPestana'] ?? 'botonPestana')
            }
            onClick={() => {
              dispatch(limpiarErrorSesion());
              setModoFormulario('registro');
            }}
          >
            Crear cuenta
          </button>
        </div>

        <form className={estilos['formulario'] ?? 'formulario'} onSubmit={manejarEnvioManual}>
          {modoFormulario === 'registro' ? (
            <>
              <div className={estilos['grupoCampo'] ?? 'grupoCampo'}>
                <label
                  htmlFor="acceso-rol"
                  className={estilos['etiquetaCampo'] ?? 'etiquetaCampo'}
                >
                  Rol en la plataforma
                </label>
                <select
                  id="acceso-rol"
                  className={estilos['entradaTexto'] ?? 'entradaTexto'}
                  value={rolRegistro}
                  onChange={(e) =>
                    setRolRegistro(e.target.value === 'cooperativa' ? 'cooperativa' : 'comprador')
                  }
                >
                  <option value="comprador">Comprador</option>
                  <option value="cooperativa">Cooperativa</option>
                </select>
              </div>

              {rolRegistro === 'cooperativa' ? (
                <div className={estilos['grupoCampo'] ?? 'grupoCampo'}>
                  <label
                    htmlFor="acceso-cooperativa"
                    className={estilos['etiquetaCampo'] ?? 'etiquetaCampo'}
                  >
                    Cooperativa asociada
                  </label>
                  <select
                    id="acceso-cooperativa"
                    className={estilos['entradaTexto'] ?? 'entradaTexto'}
                    value={cooperativaRegistroId}
                    onChange={(e) => setCooperativaRegistroId(e.target.value)}
                  >
                    {cooperativas.map((coop) => (
                      <option key={coop.id} value={coop.id}>
                        {coop.nombre} ({coop.region})
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              <div className={estilos['grupoCampo'] ?? 'grupoCampo'}>
                <label
                  htmlFor="acceso-nombre"
                  className={estilos['etiquetaCampo'] ?? 'etiquetaCampo'}
                >
                  Nombre completo
                </label>
                <input
                  id="acceso-nombre"
                  type="text"
                  required
                  className={estilos['entradaTexto'] ?? 'entradaTexto'}
                  placeholder="Ej: Mariana Vilte"
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                />
              </div>
            </>
          ) : null}

          <div className={estilos['grupoCampo'] ?? 'grupoCampo'}>
            <label
              htmlFor="acceso-correo"
              className={estilos['etiquetaCampo'] ?? 'etiquetaCampo'}
            >
              Correo electrónico
            </label>
            <input
              id="acceso-correo"
              type="email"
              required
              className={estilos['entradaTexto'] ?? 'entradaTexto'}
              placeholder="usuario@feria.local"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
            />
          </div>

          <div className={estilos['grupoCampo'] ?? 'grupoCampo'}>
            <label
              htmlFor="acceso-contrasena"
              className={estilos['etiquetaCampo'] ?? 'etiquetaCampo'}
            >
              Contraseña (mínimo 10 caracteres)
            </label>
            <input
              id="acceso-contrasena"
              type="password"
              required
              minLength={10}
              className={estilos['entradaTexto'] ?? 'entradaTexto'}
              placeholder="••••••••••"
              value={contrasena}
              onChange={(e) => setContrasena(e.target.value)}
            />
          </div>

          <button
            type="submit"
            disabled={cargando}
            className={estilos['botonPrimario'] ?? 'botonPrimario'}
          >
            {cargando
              ? 'Verificando credenciales...'
              : modoFormulario === 'login'
                ? 'Ingresar con mi cuenta'
                : 'Registrarme e ingresar'}
          </button>
        </form>
      </section>
    </div>
  );
}
