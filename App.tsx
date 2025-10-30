
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Product, Client, SaleRecord } from './types.ts';
import { PRODUCTS, CLIENTS } from './constants.ts';

const App: React.FC = () => {
    const [period, setPeriod] = useState<string>(new Date().toISOString().slice(0, 7));
    const [selectedProductId, setSelectedProductId] = useState<string>('');
    const [selectedCapacity, setSelectedCapacity] = useState<string>('');
    const [selectedClientId, setSelectedClientId] = useState<string>('');
    const [quantity, setQuantity] = useState<string>('1');
    const [sales, setSales] = useState<SaleRecord[]>([]);
    const [sanitaryNotificationValid, setSanitaryNotificationValid] = useState<boolean>(true);
    const [errorMessage, setErrorMessage] = useState<string>('');
    const importFileRef = useRef<HTMLInputElement>(null);


    const selectedProduct = useMemo(() => {
        return PRODUCTS.find(p => p.id === parseInt(selectedProductId, 10));
    }, [selectedProductId]);

    useEffect(() => {
        if (selectedProduct) {
            setSelectedCapacity(selectedProduct.Capacidades_cc[0]?.toString() || '');
        } else {
            setSelectedCapacity('');
        }
    }, [selectedProduct]);

    useEffect(() => {
        if (!selectedProduct || !period) {
            setSanitaryNotificationValid(true);
            setErrorMessage('');
            return;
        }

        const periodDate = new Date(`${period}-01T00:00:00`);
        const startDate = new Date(selectedProduct.Fecha_Inicial);
        const endDate = new Date(selectedProduct.Fecha_Final);
        
        endDate.setMonth(endDate.getMonth() + 1);
        endDate.setDate(0);
        endDate.setHours(23, 59, 59, 999);


        if (periodDate >= startDate && periodDate <= endDate) {
            setSanitaryNotificationValid(true);
            setErrorMessage('');
        } else {
            setSanitaryNotificationValid(false);
            setErrorMessage(`Alerta: La Notificación Sanitaria (${selectedProduct.Notificacion_Sanitaria}) no está vigente para el período seleccionado. Vigencia: ${selectedProduct.Fecha_Inicial} a ${selectedProduct.Fecha_Final}.`);
        }
    }, [period, selectedProduct]);
    
    const generateSku = (product: Product, capacity: number): string => {
        const capacityStr = capacity.toString().padStart(6, '0');
        return product.Codigo_SKU_Base.replace('XXXXXX', capacityStr);
    };
    
    const calculatePureAlcohol = (product: Product, capacity: number, qty: number): number => {
        const litersPerUnit = capacity / 1000;
        const totalLiters = qty * litersPerUnit;
        const pureAlcohol = totalLiters * (product.Grado_Alcoholico_GL / 100);
        return parseFloat(pureAlcohol.toFixed(4));
    };

    const handleAddSale = (e: React.FormEvent) => {
        e.preventDefault();
        const qtyNum = parseInt(quantity, 10);
        const capNum = parseInt(selectedCapacity, 10);
        const client = CLIENTS.find(c => c.id === parseInt(selectedClientId, 10));

        if (!selectedProduct || !capNum || !client || !qtyNum || qtyNum <= 0) {
            alert('Por favor, complete todos los campos correctamente.');
            return;
        }
        if (!sanitaryNotificationValid) {
            alert('No se puede agregar la venta. La Notificación Sanitaria del producto no es válida para el período.');
            return;
        }

        const newSale: SaleRecord = {
            id: new Date().toISOString() + Math.random(),
            productId: selectedProduct.id,
            sku: generateSku(selectedProduct, capNum),
            client,
            productName: selectedProduct.Producto_Denominado,
            capacity: capNum,
            quantity: qtyNum,
            pureAlcohol: calculatePureAlcohol(selectedProduct, capNum, qtyNum),
        };
        setSales([...sales, newSale]);
        setQuantity('1');
    };
    
    const handleRemoveSale = (id: string) => {
        setSales(sales.filter(sale => sale.id !== id));
    };

    const handleUpdateSaleQuantity = (id: string, newQuantityStr: string) => {
        const newQuantity = parseInt(newQuantityStr, 10);
        if (isNaN(newQuantity) || newQuantity < 0) return;

        setSales(sales.map(sale => {
            if (sale.id === id) {
                const product = PRODUCTS.find(p => p.id === sale.productId);
                if (product) {
                    return {
                        ...sale,
                        quantity: newQuantity,
                        pureAlcohol: calculatePureAlcohol(product, sale.capacity, newQuantity)
                    };
                }
            }
            return sale;
        }));
    };

    const totalPureAlcohol = useMemo(() => {
        return sales.reduce((total, sale) => total + sale.pureAlcohol, 0);
    }, [sales]);
    
    const isFormValid = selectedProductId && selectedCapacity && selectedClientId && quantity && parseInt(quantity, 10) > 0 && sanitaryNotificationValid;
    
    const handleExportXML = () => {
        const [year, month] = period.split('-');
        const xmlHeader = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>`;
        const iceData = {
            TipoIDInformante: 'R',
            IdInformante: '0903904951001', // As per example
            razonSocial: 'PINOARGOTTY LARA PEDRO PUBLIO', // As per example
            Anio: year,
            Mes: month,
            actImport: '02',
            codigoOperativo: 'ICE',
        };

        const salesXML = sales.map(sale => `
    <vta>
      <codProdICE>${sale.sku}</codProdICE>
      <gramoAzucar>0.00</gramoAzucar>
      <tipoIdCliente>R</tipoIdCliente>
      <idCliente>${sale.client.ruc}</idCliente>
      <tipoVentaICE>1</tipoVentaICE>
      <ventaICE>${sale.quantity}</ventaICE>
      <devICE>0</devICE>
      <cantProdBajaICE>0</cantProdBajaICE>
    </vta>`).join('');

        const xmlString = `${xmlHeader}
<ice>
  <TipoIDInformante>${iceData.TipoIDInformante}</TipoIDInformante>
  <IdInformante>${iceData.IdInformante}</IdInformante>
  <razonSocial>${iceData.razonSocial}</razonSocial>
  <Anio>${iceData.Anio}</Anio>
  <Mes>${iceData.Mes}</Mes>
  <actImport>${iceData.actImport}</actImport>
  <codigoOperativo>${iceData.codigoOperativo}</codigoOperativo>
  <ventas>${salesXML}
  </ventas>
</ice>`;

        const blob = new Blob([xmlString], { type: 'application/xml' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Anexo_ICE_${year}_${month}.xml`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    const handleImportXML = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const xmlString = e.target?.result as string;
                const parser = new DOMParser();
                const xmlDoc = parser.parseFromString(xmlString, "application/xml");
                
                const year = xmlDoc.getElementsByTagName('Anio')[0]?.textContent;
                const month = xmlDoc.getElementsByTagName('Mes')[0]?.textContent;
                if (year && month) {
                    setPeriod(`${year}-${month.padStart(2, '0')}`);
                }

                const vtaNodes = xmlDoc.getElementsByTagName('vta');
                const importedSales: SaleRecord[] = [];

                for (let i = 0; i < vtaNodes.length; i++) {
                    const node = vtaNodes[i];
                    const sku = node.getElementsByTagName('codProdICE')[0]?.textContent || '';
                    const clientRuc = node.getElementsByTagName('idCliente')[0]?.textContent || '';
                    const quantity = parseInt(node.getElementsByTagName('ventaICE')[0]?.textContent || '0', 10);
                    
                    const client = CLIENTS.find(c => c.ruc === clientRuc);
                    const skuParts = sku.split('-');
                    const capacity = parseInt(skuParts[4], 10);
                    const baseSkuForLookup = sku.replace(`-${skuParts[4]}-`, '-XXXXXX-');
                    const product = PRODUCTS.find(p => p.Codigo_SKU_Base === baseSkuForLookup);

                    if (client && product && capacity && quantity > 0) {
                        importedSales.push({
                            id: new Date().toISOString() + Math.random() + i,
                            productId: product.id,
                            sku,
                            client,
                            productName: product.Producto_Denominado,
                            capacity,
                            quantity,
                            pureAlcohol: calculatePureAlcohol(product, capacity, quantity),
                        });
                    }
                }
                setSales(importedSales);
                alert(`${importedSales.length} registros importados exitosamente.`);
            } catch (error) {
                console.error("Error parsing XML:", error);
                alert("Error al procesar el archivo XML. Asegúrese de que el formato sea correcto.");
            } finally {
                 if (importFileRef.current) {
                    importFileRef.current.value = "";
                }
            }
        };
        reader.readAsText(file);
    };

    const handleClearFields = () => {
        setPeriod(new Date().toISOString().slice(0, 7));
        setSelectedProductId('');
        setSelectedCapacity('');
        setSelectedClientId('');
        setQuantity('1');
        setSales([]);
        setErrorMessage('');
        setSanitaryNotificationValid(true);
        if (importFileRef.current) {
            importFileRef.current.value = "";
        }
    };


    return (
        <div className="bg-slate-100 min-h-screen text-slate-800 font-sans">
            <div className="container mx-auto p-4 md:p-8">
                <header className="mb-8">
                    <h1 className="text-4xl font-bold text-slate-900">Calculadora Anexo ICE</h1>
                    <p className="text-slate-600 mt-2">Simulador de ventas y cálculo de alcohol puro para Toscavini.</p>
                </header>
                
                {errorMessage && (
                    <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-4 mb-6" role="alert">
                        <p className="font-bold">Error de Validación</p>
                        <p>{errorMessage}</p>
                    </div>
                )}

                <div className="bg-white p-6 rounded-lg shadow-md mb-8">
                    <form onSubmit={handleAddSale} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
                        <div className="flex flex-col">
                            <label htmlFor="period" className="mb-1 font-semibold text-sm">Período (MM/AAAA)</label>
                            <input type="month" id="period" value={period} onChange={e => setPeriod(e.target.value)} className="p-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500" />
                        </div>
                        <div className="flex flex-col lg:col-span-2">
                            <label htmlFor="product" className="mb-1 font-semibold text-sm">Producto</label>
                            <select id="product" value={selectedProductId} onChange={e => setSelectedProductId(e.target.value)} className="p-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500">
                                <option value="">Seleccione un producto</option>
                                {PRODUCTS.map(p => (
                                    <option key={p.id} value={p.id}>
                                        {p.Producto_Denominado} ({p.Codigo_SKU_Base.split('-')[2]})
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="flex flex-col">
                            <label htmlFor="capacity" className="mb-1 font-semibold text-sm">Capacidad (c.c.)</label>
                            <select id="capacity" value={selectedCapacity} onChange={e => setSelectedCapacity(e.target.value)} disabled={!selectedProduct} className="p-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-slate-200">
                                {selectedProduct?.Capacidades_cc.map(c => <option key={c} value={c}>{c}</option>)}
                            </select>
                        </div>
                         <div className="flex flex-col lg:col-span-2">
                            <label htmlFor="client" className="mb-1 font-semibold text-sm">Cliente</label>
                             <select id="client" value={selectedClientId} onChange={e => setSelectedClientId(e.target.value)} className="p-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500">
                                <option value="">Seleccione un cliente</option>
                                {CLIENTS.map(c => <option key={c.id} value={c.id}>{c.razonSocial}</option>)}
                            </select>
                        </div>
                        <div className="flex flex-col">
                            <label htmlFor="quantity" className="mb-1 font-semibold text-sm">Cantidad Vendida</label>
                            <input type="number" id="quantity" value={quantity} onChange={e => setQuantity(e.target.value)} min="1" className="p-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500" />
                        </div>
                        <div className="lg:col-span-2 flex gap-2">
                            <button
                                type="button"
                                onClick={handleClearFields}
                                className="w-full bg-gray-500 text-white font-bold p-2 rounded-md hover:bg-gray-600 transition-colors duration-200"
                            >
                                Limpiar Campos
                            </button>
                            <button type="submit" disabled={!isFormValid} className="w-full bg-blue-600 text-white font-bold p-2 rounded-md hover:bg-blue-700 disabled:bg-slate-400 disabled:cursor-not-allowed transition-colors duration-200">
                                Agregar Venta
                            </button>
                        </div>
                    </form>
                </div>

                <div className="bg-white p-6 rounded-lg shadow-md">
                    <h2 className="text-2xl font-bold mb-4">Registros de Venta para el Período {period}</h2>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead className="bg-slate-200 text-sm uppercase">
                                <tr>
                                    <th className="p-3">Código SKU</th>
                                    <th className="p-3">Cliente</th>
                                    <th className="p-3 w-32">Cantidad</th>
                                    <th className="p-3">Alcohol Puro (L)</th>
                                    <th className="p-3">Acción</th>
                                </tr>
                            </thead>
                            <tbody>
                                {sales.length === 0 ? (
                                    <tr><td colSpan={5} className="text-center p-6 text-slate-500">No hay ventas registradas.</td></tr>
                                ) : (
                                    sales.map(sale => (
                                        <tr key={sale.id} className="border-b border-slate-200 hover:bg-slate-50">
                                            <td className="p-3 font-mono text-xs">{sale.sku}</td>
                                            <td className="p-3">{sale.client.razonSocial} <span className="block text-xs text-slate-500">{sale.client.ruc}</span></td>
                                            <td className="p-3">
                                                <input 
                                                  type="number" 
                                                  value={sale.quantity} 
                                                  onChange={(e) => handleUpdateSaleQuantity(sale.id, e.target.value)}
                                                  min="0"
                                                  className="w-24 p-1 border border-slate-300 rounded-md text-center focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                                />
                                            </td>
                                            <td className="p-3 text-center font-semibold">{sale.pureAlcohol.toFixed(4)}</td>
                                            <td className="p-3 text-center">
                                                <button onClick={() => handleRemoveSale(sale.id)} className="text-red-500 hover:text-red-700" aria-label="Eliminar venta">
                                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                                        <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm4 0a1 1 0 012 0v6a1 1 0 11-2 0V8z" clipRule="evenodd" />
                                                    </svg>
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                            <tfoot>
                                <tr className="bg-slate-200 font-bold text-lg">
                                    <td colSpan={3} className="p-4 text-right">Total Alcohol Puro Declarado (Litros):</td>
                                    <td colSpan={2} className="p-4 text-left">{totalPureAlcohol.toFixed(4)}</td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                    <div className="mt-6 flex flex-col md:flex-row gap-4 justify-end">
                        <input type="file" ref={importFileRef} onChange={handleImportXML} accept=".xml" className="hidden" />
                        <button onClick={() => importFileRef.current?.click()} className="bg-gray-500 text-white font-bold py-2 px-4 rounded-md hover:bg-gray-600 transition-colors duration-200">
                           Importar XML
                        </button>
                        <button onClick={handleExportXML} disabled={sales.length === 0} className="bg-green-600 text-white font-bold py-2 px-4 rounded-md hover:bg-green-700 disabled:bg-slate-400 disabled:cursor-not-allowed transition-colors duration-200">
                           Exportar a XML
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default App;